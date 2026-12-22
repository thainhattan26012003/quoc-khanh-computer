import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { staffViews } from '@/admin/views'
import { staffEndpoint } from '@/endpoints/staff/respond'

// Chốt chặn cơ học cho các task sau (kế hoạch mục 5.4, rà soát T3):
// - Payload coi view có `path` riêng là công khai, nên mỗi view phải gọi `await staffCtx(props)` trước mọi việc khác.
// - Mọi endpoint /api/staff/* phải khai báo bằng `staffEndpoint` (401 + no-store).

const SRC = path.resolve(__dirname, '../../src')
const VIEWS_DIR = path.join(SRC, 'components/staff/views')
const ENDPOINTS_DIR = path.join(SRC, 'endpoints/staff')

const EXPECTED_VIEWS: Record<string, string> = {
  'Overview.tsx': 'Overview',
  'VoucherList.tsx': 'VoucherList',
  'VoucherDocView.tsx': 'VoucherDocView',
  'StockList.tsx': 'StockList',
  'LedgerList.tsx': 'LedgerList',
  'Reports.tsx': 'Reports',
  'Excel.tsx': 'Excel',
  'QuickOrderView.tsx': 'QuickOrderView',
  'Inbox.tsx': 'Inbox',
}

/** Bỏ chú thích để tìm câu lệnh đầu tiên của thân hàm. */
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** Mọi hàm được export trong file: tên, có async không, tên tham số đầu, câu lệnh đầu tiên của thân. */
function exportedFunctions(source: string) {
  const code = stripComments(source)
  const out: { name: string; isAsync: boolean; param: string; first: string }[] = []
  // `export async function Name(props: …) {` — chữ ký có thể xuống dòng; kiểu trả về (nếu có) không chứa `{`.
  const re = /export\s+(async\s+)?function\s+(\w+)\s*\(\s*(\w*)[^)]*\)\s*(?::[^{]*)?\{/g
  for (const m of code.matchAll(re)) {
    const body = code.slice(m.index + m[0].length).trimStart()
    out.push({
      name: m[2],
      isAsync: Boolean(m[1]),
      param: m[3],
      first: body.slice(0, 300).replace(/\s+/g, ' '),
    })
  }
  return out
}

describe('view quản trị gọi staffCtx trước mọi việc khác', () => {
  const files = readdirSync(VIEWS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.tsx'))
    .map((e) => e.name)
    .sort()

  it('đúng 9 file view ở cấp trên của thư mục views', () => {
    expect(files).toEqual(Object.keys(EXPECTED_VIEWS).sort())
  })

  it.each(Object.entries(EXPECTED_VIEWS))(
    '%s: export %s, câu đầu là await staffCtx(props)',
    (file, name) => {
      const fns = exportedFunctions(readFileSync(path.join(VIEWS_DIR, file), 'utf8'))
      const view = fns.find((f) => f.name === name)
      expect(view, `${file} phải export function ${name}`).toBeDefined()
      // Mọi hàm export trong thư mục views là một view: hàm nào cũng phải chặn trước.
      for (const f of fns) {
        expect(f.isAsync, `${file}: ${f.name} phải là async`).toBe(true)
        expect(f.param, `${file}: ${f.name} phải nhận props`).not.toBe('')
        const gate = new RegExp(
          `^(?:const\\s+(?:\\w+|\\{[^}]*\\})\\s*=\\s*)?await\\s+staffCtx\\(\\s*${f.param}\\s*\\)`,
        )
        expect(
          f.first,
          `${file}: câu đầu của ${f.name} phải là await staffCtx(${f.param})`,
        ).toMatch(gate)
      }
    },
  )

  it('kiểm được trường hợp sai (chính bộ dò không dễ dãi)', () => {
    const bad = `export async function X(props: P) {\n  const rows = await load(props.payload)\n  await staffCtx(props)\n}`
    const [f] = exportedFunctions(bad)
    expect(f.first).not.toMatch(
      /^(?:const\s+(?:\w+|\{[^}]*\})\s*=\s*)?await\s+staffCtx\(\s*props\s*\)/,
    )
    const good = `export async function X(\n  props: AdminViewServerProps,\n) {\n  // chặn trước\n  const { payload, sp } = await staffCtx(props)\n}`
    expect(exportedFunctions(good)[0].first).toMatch(
      /^const \{ payload, sp \} = await staffCtx\(props\)/,
    )
  })
})

describe('staffViews trỏ tới file và export có thật', () => {
  const importMap = readFileSync(path.join(SRC, 'app/(payload)/admin/importMap.js'), 'utf8')

  it.each(Object.entries(staffViews))('%s', (_key, view) => {
    const [file, name] = view.Component.split('#')
    const abs = path.join(SRC, `${file}.tsx`)
    expect(existsSync(abs), `${abs} không có`).toBe(true)
    expect(exportedFunctions(readFileSync(abs, 'utf8')).map((f) => f.name)).toContain(name)
    // importMap đã sinh lại (pnpm generate:importmap) cho đường dẫn này.
    expect(importMap).toContain(`"${view.Component}"`)
  })
})

describe('endpoint /api/staff/* khai báo bằng staffEndpoint', () => {
  const files = readdirSync(ENDPOINTS_DIR).filter((f) => f.endsWith('.ts') && f !== 'respond.ts')

  it.each(files)('%s', (file) => {
    const code = stripComments(readFileSync(path.join(ENDPOINTS_DIR, file), 'utf8'))
    const exports = [...code.matchAll(/export\s+const\s+(\w+)\s*(?::[^=]*)?=\s*(\w+)/g)]
    expect(exports.length, `${file} phải export endpoint`).toBeGreaterThan(0)
    for (const m of exports)
      expect(m[2], `${file}: ${m[1]} phải = staffEndpoint(…)`).toBe('staffEndpoint')
  })
})

describe('staffEndpoint', () => {
  const reqOf = (user: unknown) =>
    ({ user, routeParams: {}, query: {} }) as unknown as PayloadRequest
  const staff = { id: 1, collection: 'users' }

  it('chưa đăng nhập: 401 no-store, không chạy handler', async () => {
    const handler = vi.fn(() => new Response('x'))
    const e = staffEndpoint({ path: '/staff/x', method: 'get', handler })
    const res = await e.handler(reqOf(null))
    expect(res.status).toBe(401)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'unauthorized' })
    expect(handler).not.toHaveBeenCalled()
  })

  it('phản hồi không phải JSON (xlsx) cũng được đặt no-store, giữ nguyên thân và header khác', async () => {
    const e = staffEndpoint({
      path: '/staff/x',
      method: 'get',
      handler: (_req, user) =>
        new Response(new Uint8Array([80, 75, user.id]), {
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control': 'public, max-age=60',
          },
        }),
    })
    const res = await e.handler(reqOf(staff))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('Content-Type')).toContain('spreadsheetml')
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([80, 75, 1])
  })

  it('handler ném lỗi: 500 no-store với câu tiếng Việt, ghi log, không lộ chi tiết', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const e = staffEndpoint({
      path: '/staff/x',
      method: 'get',
      handler: () => {
        throw new Error('db down: secret detail')
      },
    })
    const res = await e.handler(reqOf(staff))
    expect(res.status).toBe(500)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'Lỗi máy chủ, thử lại sau.' })
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('phản hồi có header bất biến (Response.redirect) vẫn được đặt no-store', async () => {
    const e = staffEndpoint({
      path: '/staff/x',
      method: 'get',
      handler: () => Response.redirect('http://localhost/a', 302),
    })
    const res = await e.handler(reqOf(staff))
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('http://localhost/a')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })
})
