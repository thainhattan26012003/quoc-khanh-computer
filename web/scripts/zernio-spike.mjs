#!/usr/bin/env node
// Zernio spike: thử Zernio với fanpage thật. Không có dependency, cần Node 22+.
//
// Cách dùng (chạy từ thư mục gốc repo):
//   node web/scripts/zernio-spike.mjs --accounts
//   node web/scripts/zernio-spike.mjs --listen 3297
//   node web/scripts/zernio-spike.mjs --webhook https://<tunnel>/
//   node web/scripts/zernio-spike.mjs --send <conversationId> <chữ>
//   node web/scripts/zernio-spike.mjs --human-agent <conversationId> <chữ>
//   node web/scripts/zernio-spike.mjs --reply-comment <commentId> <chữ>
//   node web/scripts/zernio-spike.mjs --private-reply <commentId> <chữ>
// Tùy chọn cho bốn lệnh gửi: --key <khóa> dùng lại một Idempotency-Key (thử gửi lại).
//
// Biến: ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID, ZERNIO_WEBHOOK_SECRET (đọc từ web/.env.local
// nếu chưa có trong môi trường). Script không bao giờ in khóa hay khóa ký.
// Chữ ký webhook: Standard Webhooks, giống verifyZernioSignature trong
// web/src/lib/inbox/social/zernio.ts.

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = (process.env.ZERNIO_API_BASE || 'https://api.zernio.com/v2').replace(/\/$/, '');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.resolve(HERE, '..', '.env.local');
const RAW_DIR = path.resolve(HERE, '..', 'tests', 'fixtures', 'zernio', 'raw');
const TIMEOUT_MS = 10_000;
const TOLERANCE_SECONDS = 300;

const USAGE = `Zernio spike. Dùng một trong các lệnh:
  --accounts                              liệt kê tài khoản (id, platform, displayName, status)
  --listen <cổng>                         nhận webhook, kiểm chữ ký, ghi vào tests/fixtures/zernio/raw/
  --webhook <url>                         tạo webhook, ghi khóa ký vào ZERNIO_WEBHOOK_SECRET
  --send <conversationId> <chữ>           gửi tin trong cửa sổ 24 giờ
  --human-agent <conversationId> <chữ>    gửi kèm tag HUMAN_AGENT (24 giờ đến 7 ngày)
  --reply-comment <commentId> <chữ>       trả lời công khai một bình luận
  --private-reply <commentId> <chữ>       nhắn riêng cho người bình luận
  Thêm --key <khóa> vào bốn lệnh gửi để dùng lại Idempotency-Key.
Cấu hình trong web/.env.local: ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID, ZERNIO_WEBHOOK_SECRET.`;

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// Cập nhật hoặc thêm đúng một dòng KEY=VALUE, giữ nguyên các dòng khác.
export function setEnvLine(file, key, value) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text === '' ? [] : text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const re = new RegExp(`^\\s*(export\\s+)?${key}\\s*=`);
  const at = lines.findIndex((l) => re.test(l));
  if (at >= 0) lines[at] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  writeFileSync(file, lines.join(eol) + eol);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function need(name) {
  const v = process.env[name];
  if (!v) fail(`Thiếu ${name}. Thêm vào web/.env.local rồi chạy lại.`);
  return v;
}

// Gọi API Zernio. Trả { status, text } hoặc { networkError }. Không in header.
async function call(method, route, body, idempotencyKey) {
  const headers = { Authorization: `Bearer ${need('ZERNIO_API_KEY')}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method === 'POST') headers['Idempotency-Key'] = idempotencyKey ?? randomUUID();
  try {
    const res = await fetch(`${API_BASE}${route}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { networkError: e?.name ?? 'Error' };
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Chữ ký webhook: giống verifyZernioSignature ở web/src/lib/inbox/social/zernio.ts.
export function verifySignature({ id, timestamp, signature, rawBody, secret, now = new Date() }) {
  if (!id || !timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(now.getTime() / 1000) - ts) > TOLERANCE_SECONDS) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();
  for (const part of signature.split(' ')) {
    const [version, value] = part.split(',');
    if (version !== 'v1' || !value) continue;
    const got = Buffer.from(value, 'base64');
    if (got.length === expected.length && timingSafeEqual(got, expected)) return true;
  }
  return false;
}

async function cmdAccounts() {
  const r = await call('GET', '/accounts');
  if (r.networkError) fail(`Lỗi mạng: ${r.networkError}`);
  console.log(`HTTP ${r.status}`);
  const data = parseJson(r.text);
  const list = Array.isArray(data) ? data : (data?.accounts ?? data?.data ?? null);
  if (r.status !== 200 || !Array.isArray(list)) {
    console.log(r.text);
    process.exit(1);
  }
  for (const a of list) {
    console.log(`id: ${a._id ?? a.id} · platform: ${a.platform} · displayName: ${a.displayName ?? a.name ?? ''} · status: ${a.status ?? ''}`);
  }
  if (list.length === 0) console.log('Chưa có tài khoản nào. Nối fanpage trong trang Zernio trước.');
  console.log('Chép id của fanpage vào web/.env.local: ZERNIO_ACCOUNT_ID=<id>');
}

function nextRawName(type) {
  mkdirSync(RAW_DIR, { recursive: true });
  const safe = String(type).replace(/[^a-zA-Z0-9._-]/g, '_');
  const used = readdirSync(RAW_DIR).filter((f) => f.startsWith(`${safe}-`) && f.endsWith('.json')).length;
  return path.join(RAW_DIR, `${safe}-${used + 1}.json`);
}

function cmdListen(portArg) {
  const port = Number(portArg);
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('Cổng không hợp lệ. Ví dụ: --listen 3297');
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;
  if (!secret) fail('Thiếu ZERNIO_WEBHOOK_SECRET. Chạy --webhook <url> trước để tạo webhook và lưu khóa ký.');
  const MAX_BODY = 1_000_000;
  const server = createServer((req, res) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        if (!tooBig) {
          tooBig = true;
          res.statusCode = 413;
          res.end('too large');
          req.destroy();
        }
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooBig) return;
      try {
        const rawBody = Buffer.concat(chunks).toString('utf8');
        const ok = verifySignature({
          id: req.headers['webhook-id'],
          timestamp: req.headers['webhook-timestamp'],
          signature: req.headers['webhook-signature'],
          rawBody,
          secret,
        });
        const body = parseJson(rawBody);
        const type = String(body?.type ?? 'khong-ro').slice(0, 60);
        const file = nextRawName(ok ? type : 'invalid');
        writeFileSync(file, rawBody);
        const extra = ok && type === 'message.sent' ? ` · sentVia: ${body?.data?.object?.sentVia ?? '(không có)'}` : '';
        console.log(`${new Date().toISOString()} · ${ok ? type : '(chữ ký sai)'} · chữ ký: ${ok ? 'ĐÚNG' : 'SAI'}${extra} · ${path.basename(file)}`);
        res.statusCode = ok ? 200 : 401;
        res.end(ok ? 'ok' : 'invalid signature');
      } catch (e) {
        console.log(`Lỗi xử lý sự kiện: ${e?.name ?? 'Error'}`);
        res.statusCode = 500;
        res.end('error');
      }
    });
  });
  server.listen(port, () => console.log(`Đang nghe cổng ${port}. Ctrl+C để dừng. Sự kiện ghi vào ${RAW_DIR}`));
}

async function cmdWebhook(url) {
  if (!/^https:\/\//.test(url ?? '')) fail('Cần url https, ví dụ: --webhook https://abc.trycloudflare.com/');
  const accountId = need('ZERNIO_ACCOUNT_ID');
  const r = await call('POST', '/webhooks', {
    name: 'hop-thu-thu',
    url,
    events: ['message.received', 'message.sent', 'comment.received'],
    accountIds: [accountId],
  });
  if (r.networkError) fail(`Lỗi mạng: ${r.networkError}`);
  console.log(`HTTP ${r.status}`);
  const data = parseJson(r.text);
  const webhook = data?.webhook ?? data;
  const id = webhook?._id ?? webhook?.id;
  if (r.status < 200 || r.status >= 300 || !id) {
    console.log(r.text.replace(/whsec_[A-Za-z0-9+/=_-]+/g, 'whsec_***'));
    process.exit(1);
  }
  let secret = typeof webhook.secret === 'string' ? webhook.secret : null;
  if (!secret) {
    const c = await call('GET', `/webhooks/${encodeURIComponent(id)}/credentials`);
    const cd = parseJson(c.text ?? '');
    if (typeof cd?.secret === 'string') secret = cd.secret;
  }
  console.log(`webhook id: ${id}`);
  if (!secret) fail('Không lấy được khóa ký. Mở webhook trong trang Zernio để xem, rồi tự ghi ZERNIO_WEBHOOK_SECRET vào web/.env.local.');
  setEnvLine(ENV_FILE, 'ZERNIO_WEBHOOK_SECRET', secret);
  console.log('Đã ghi ZERNIO_WEBHOOK_SECRET vào web/.env.local (không in ra màn hình).');
}

async function cmdSend(kind, target, text, key) {
  if (!target || !text) fail(`Thiếu đối số.\n${USAGE}`);
  const spec = {
    send: ['/messages', { conversationId: target, message: text }],
    'human-agent': ['/messages', { conversationId: target, message: text, messagingType: 'MESSAGE_TAG', messageTag: 'HUMAN_AGENT' }],
    'reply-comment': [`/comments/${encodeURIComponent(target)}/replies`, { text }],
    'private-reply': [`/comments/${encodeURIComponent(target)}/private-replies`, { text }],
  }[kind];
  const idem = key ?? randomUUID();
  console.log(`Idempotency-Key: ${idem}`);
  const r = await call('POST', spec[0], spec[1], idem);
  if (r.networkError) {
    console.log(`Lỗi mạng hoặc hết giờ: ${r.networkError}`);
    process.exit(1);
  }
  console.log(`HTTP ${r.status}`);
  console.log(r.text);
  if (r.status < 200 || r.status >= 300) process.exit(1);
}

async function main(argv) {
  loadEnvFile(ENV_FILE);
  const args = [...argv];
  const ki = args.indexOf('--key');
  let key;
  if (ki >= 0) {
    key = args[ki + 1];
    if (!key) fail('--key cần một giá trị.');
    args.splice(ki, 2);
  }
  const [cmd, a, ...rest] = args;
  switch (cmd) {
    case '--accounts':
      return cmdAccounts();
    case '--listen':
      return cmdListen(a);
    case '--webhook':
      return cmdWebhook(a);
    case '--send':
    case '--human-agent':
    case '--reply-comment':
    case '--private-reply':
      return cmdSend(cmd.slice(2), a, rest.join(' '), key);
    default:
      console.log(USAGE);
      if (cmd && cmd !== '--help' && cmd !== '-h') process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
