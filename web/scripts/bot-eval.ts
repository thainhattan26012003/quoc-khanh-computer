// Chạy thử bot với câu hỏi thật: pnpm exec tsx scripts/bot-eval.ts <file câu hỏi> [--model <model>] [--yes]
// Gọi Claude THẬT nên tốn tiền; không có --yes thì chỉ báo số câu và model rồi dừng (không chạm mạng hay DB).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { config as loadEnv } from 'dotenv'

const USAGE = `Dùng: pnpm exec tsx scripts/bot-eval.ts <file-cau-hoi.json> [--model <model>] [--yes]

  <file-cau-hoi.json>  [{ "kenh": "messenger" | "comment" | "web", "cau": "..." }]
                       Để ngoài git, ví dụ data/bot-cau-hoi.json (đã bỏ tên, số điện thoại).
  --model <model>      Model thử, ví dụ claude-sonnet-5-5 hoặc claude-haiku-5-5. Mặc định: BOT_MODEL hoặc claude-opus-5-5.
  --yes                Xác nhận gọi Claude thật (tốn tiền). Thiếu thì script chỉ báo số câu và model rồi dừng.
  --help               In hướng dẫn này.

Kết quả: data/bot-eval-<model>-<YYYY-MM-DD>.md. Dùng DB dev (DATABASE_URL trong .env.local) để tra sản phẩm.`

type Kenh = 'messenger' | 'comment' | 'web'
type Cau = { kenh: Kenh; cau: string }
const KENH: Kenh[] = ['messenger', 'comment', 'web']

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
	console.log(USAGE)
	process.exit(0)
}
const yes = args.includes('--yes')
const mi = args.indexOf('--model')
const modelArg = mi >= 0 ? args[mi + 1] : undefined
if (mi >= 0 && (!modelArg || modelArg.startsWith('--'))) {
	console.error('Thiếu giá trị sau --model.\n\n' + USAGE)
	process.exit(1)
}
const file = args.find((a, i) => !a.startsWith('--') && (mi < 0 || i !== mi + 1))
if (!file) {
	console.error('Thiếu file câu hỏi.\n\n' + USAGE)
	process.exit(1)
}

let questions: Cau[]
try {
	const raw: unknown = JSON.parse(readFileSync(resolve(file), 'utf8'))
	if (!Array.isArray(raw) || !raw.length) throw new Error('file phải là mảng không rỗng')
	questions = raw.map((r, i) => {
		const o = r as { kenh?: unknown; cau?: unknown }
		if (!KENH.includes(o.kenh as Kenh) || typeof o.cau !== 'string' || !o.cau.trim()) {
			throw new Error(`dòng ${i + 1}: cần "kenh" (messenger | comment | web) và "cau" (chữ)`)
		}
		return { kenh: o.kenh as Kenh, cau: o.cau.trim() }
	})
} catch (e) {
	console.error(`Không đọc được ${file}: ${(e as Error).message}`)
	process.exit(1)
}

loadEnv({ path: '.env.local' })
if (modelArg) process.env.BOT_MODEL = modelArg
const { botModel, createMessageFn } = await import('../src/lib/inbox/bot/client')
const model = botModel()

console.log(`Sẽ gọi Claude thật cho ${questions.length} câu bằng model ${model}.`)
if (!yes) {
	console.log('Thêm --yes để chạy thật (tốn tiền).')
	process.exit(0)
}
if (!process.env.ANTHROPIC_API_KEY) {
	console.error('Thiếu ANTHROPIC_API_KEY trong .env.local.')
	process.exit(1)
}

const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('../src/payload.config')
const { generateReply } = await import('../src/lib/inbox/bot/reply')
const { searchProductsForBot } = await import('../src/lib/inbox/bot/products')
const { loadShopInfo } = await import('../src/lib/inbox/bot/shop')

const payload = await getPayload({ config: payloadConfig })
const shop = await loadShopInfo(payload)
const deps = {
	createMessage: createMessageFn(),
	searchProducts: (q: string) => searchProductsForBot(payload, q),
	model,
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
const rows: string[] = []
let n = 0
for (const q of questions) {
	n++
	const t0 = Date.now()
	let decision: string
	let text: string
	try {
		const d = await generateReply({ channel: q.kenh, turns: [{ role: 'customer', text: q.cau }], shop }, deps)
		if (d.kind === 'reply') [decision, text] = ['trả lời', d.text]
		else if (d.kind === 'handoff') [decision, text] = ['chuyển người', `lý do: ${d.reason}`]
		else if (d.kind === 'private_reply') [decision, text] = ['nhắn riêng', `công khai: ${d.publicText} | riêng: ${d.privateText}`]
		else [decision, text] = ['bỏ qua', '']
	} catch (e) {
		;[decision, text] = ['LỖI', (e as Error).message]
	}
	const sec = (Date.now() - t0) / 1000
	console.log(`[${n}/${questions.length}] ${q.kenh} | ${decision} | ${sec.toFixed(1)}s\n  Hỏi: ${q.cau}\n  Bot: ${text}`)
	rows.push(`| ${n} | ${q.kenh} | ${cell(q.cau)} | ${decision} | ${cell(text)} | ${sec.toFixed(1)} |  |`)
}

const day = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
const out = resolve(`data/bot-eval-${model}-${day}.md`)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(
	out,
	`# Chạy thử bot: ${model}, ${day}\n\nChủ chấm cột cuối: đúng giá, đúng tình trạng, chuyển người đúng lúc, dưới 30 giây.\n\n| # | Kênh | Khách hỏi | Quyết định | Bot trả lời | Giây | Chấm |\n|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`,
)
console.log(`Đã ghi ${out}`)
process.exit(0)
