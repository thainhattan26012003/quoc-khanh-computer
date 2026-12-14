#!/usr/bin/env node
// Zalo Bot spike: gửi tin thử và tìm chat_id. Không có dependency, cần Node 22+.
//
// Cách dùng:
//   node web/scripts/zalo-bot-spike.mjs            gửi tin thử "[Thử] Đơn #TEST lúc <giờ>"
//   node web/scripts/zalo-bot-spike.mjs --updates  liệt kê chat_id và tên người gửi
//
// Biến môi trường: ZALO_BOT_TOKEN, ZALO_BOT_CHAT_ID.
// Nếu thiếu, script thử đọc web/.env.local (định dạng KEY=VALUE).
// Script không bao giờ in token hay URL đầy đủ.
// Định dạng API cần kiểm tra lại theo tài liệu tại bot.zaloplatforms.com/docs.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://bot-api.zaloplatforms.com';
const ENV_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '.env.local',
);
const TIMEOUT_MS = 15000;

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// Giờ địa phương Việt Nam dạng HH:mm dd/mm/yyyy.
function localTimeVN(date = new Date()) {
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('hour')}:${get('minute')} ${get('day')}/${get('month')}/${get('year')}`;
}

// Gọi một method của Bot API. Trả về { status, data } hoặc { networkError }.
// Lỗi mạng chỉ in tên lỗi, không in message (message có thể chứa URL).
async function callApi(token, method, body) {
  const url = `${API_BASE}/bot${token}/${method}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch (err) {
    return { networkError: err?.name ?? 'Error' };
  }
}

function printResponseSummary(result) {
  const data = result.data ?? {};
  console.log(`HTTP: ${result.status}`);
  console.log(`ok: ${data.ok}`);
  if (data.error_code !== undefined) console.log(`error_code: ${data.error_code}`);
  if (data.description !== undefined) {
    const d = data.description;
    console.log(`description: ${typeof d === 'string' ? d : JSON.stringify(d)}`);
  }
}

// Tìm mọi object có chat.id (hoặc chat_id) trong response của getUpdates.
function collectChats(node, out = new Map()) {
  if (Array.isArray(node)) {
    for (const item of node) collectChats(item, out);
  } else if (node && typeof node === 'object') {
    const chatId = node.chat?.id ?? node.chat_id;
    if (chatId !== undefined) {
      const from = node.from ?? node.sender ?? {};
      const name = from.display_name ?? from.name ?? from.user_name ?? '(không rõ tên)';
      out.set(String(chatId), name);
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') collectChats(value, out);
    }
  }
  return out;
}

async function runUpdates(token) {
  const result = await callApi(token, 'getUpdates', {});
  if (result.networkError) {
    console.log(`Lỗi mạng (${result.networkError}), không có HTTP status.`);
    return 1;
  }
  printResponseSummary(result);
  if (result.data?.ok !== true) {
    console.log('Không lấy được cập nhật. Kiểm tra lại token và định dạng API.');
    return 1;
  }
  const chats = collectChats(result.data.result ?? result.data);
  if (chats.size === 0) {
    console.log('Chưa thấy tin nhắn nào. Hãy nhắn cho bot một tin rồi chạy lại lệnh này.');
    return 0;
  }
  for (const [chatId, name] of chats) {
    console.log(`chat_id: ${chatId} · người gửi: ${name}`);
  }
  return 0;
}

async function runSend(token, chatId) {
  const text = `[Thử] Đơn #TEST lúc ${localTimeVN()}`;
  const result = await callApi(token, 'sendMessage', { chat_id: chatId, text });
  if (result.networkError) {
    console.log(`Lỗi mạng (${result.networkError}), không có HTTP status.`);
    return 1;
  }
  printResponseSummary(result);
  if (result.data?.ok !== true) {
    console.log('Gửi thất bại: ok không phải true.');
    return 1;
  }
  console.log('Gửi thành công. Kiểm tra tin nhắn trong Zalo của chủ cửa hàng.');
  return 0;
}

async function main() {
  const updatesMode = process.argv.includes('--updates');

  if (!process.env.ZALO_BOT_TOKEN || (!updatesMode && !process.env.ZALO_BOT_CHAT_ID)) {
    loadEnvFile(ENV_FILE);
  }

  const token = process.env.ZALO_BOT_TOKEN;
  const chatId = process.env.ZALO_BOT_CHAT_ID;

  if (!token) {
    console.log('Thiếu biến ZALO_BOT_TOKEN. Hãy đặt biến môi trường hoặc tạo web/.env.local (không commit file này).');
    process.exit(1);
  }

  if (updatesMode) {
    process.exit(await runUpdates(token));
  }

  if (!chatId) {
    console.log('Thiếu biến ZALO_BOT_CHAT_ID. Chạy "node web/scripts/zalo-bot-spike.mjs --updates" để lấy chat_id.');
    process.exit(1);
  }

  process.exit(await runSend(token, chatId));
}

main();
