import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = path.resolve(__dirname, '../../src')
// Trang khách (tokens.css) và quản trị (staff-tokens.css, chỉ nạp ở /admin) dùng chung một bảng tên.
const tokensCss = ['styles/tokens.css', 'styles/staff-tokens.css'].map((f) => readFileSync(path.join(SRC, f), 'utf8')).join('\n')

const tokens = new Map<string, string>()
for (const m of tokensCss.matchAll(/(--c-[\w-]+):\s*(#[0-9a-f]{6})\b/gi)) tokens.set(m[1], m[2].toLowerCase())

const hex = (name: string): string => {
  if (name.startsWith('#')) return name
  const v = tokens.get(name)
  if (!v) throw new Error(`token ${name} không có trong tokens.css hay staff-tokens.css`)
  return v
}

const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (fg: string, bg: string) => {
  const [a, b] = [luminance(hex(fg)), luminance(hex(bg))].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

// WCAG 1.4.3 (text 4.5:1; main text held to 7:1 for long spec tables) and 1.4.11 (control borders 3:1).
const PAIRS: [fg: string, bg: string, min: number][] = [
  ['--c-ink', '--c-bg', 7],
  ['--c-ink', '--c-canvas', 7],
  ['--c-ink', '--c-soft', 7],
  ['--c-muted', '--c-bg', 4.5],
  ['--c-muted', '--c-canvas', 4.5],
  ['--c-muted', '--c-soft', 4.5],
  ['--c-accent-text', '--c-bg', 4.5],
  ['--c-accent-text', '--c-canvas', 4.5],
  ['--c-accent-text', '--c-soft', 4.5],
  ['--c-on-accent', '--c-accent', 4.5],
  ['--c-on-accent', '--c-accent-hover', 4.5], // nút chính khi rê chuột (quản trị)
  // Status and sale colours also sit on the canvas (listing) and inside the soft price box (product page).
  ...(['--c-sale', '--c-stock', '--c-preorder', '--c-out'] as const).flatMap((fg) => (['--c-bg', '--c-canvas', '--c-soft'] as const).map((bg): [string, string, number] => [fg, bg, 4.5])),
  ['--c-error', '--c-bg', 4.5],
  ['#ffffff', '--c-zalo', 4.5],
  ['--c-zalo', '--c-bg', 4.5],
  ['--c-zalo', '--c-zalo-soft', 4.5],
  ['--c-control', '--c-bg', 3],
  ['--c-control', '--c-canvas', 3],
  // Nền sân khấu ảnh và các nền màu nhạt: chữ đặt trên đó.
  ...(['--c-stage', '--c-tint-1', '--c-tint-2', '--c-tint-3', '--c-tint-4', '--c-tint-5', '--c-tint-6'] as const).flatMap((bg) =>
    ([['--c-ink', 7], ['--c-muted', 4.5], ['--c-accent-text', 4.5], ['--c-sale', 4.5]] as const).map((p): [string, string, number] => [p[0], bg, p[1]]),
  ),
  // Quản trị (staff-tokens.css): chữ thông tin trên nền trắng, canvas và nền nhạt của nó; mỗi màu trạng thái trên nền nhạt
  // cùng nghĩa (huy hiệu, con dấu); chữ mực trên cả 5 nền nhạt.
  ...(['--c-bg', '--c-canvas', '--c-info-soft'] as const).map((bg): [string, string, number] => ['--c-info', bg, 4.5]),
  ['--c-stock', '--c-ok-soft', 4.5],
  ['--c-preorder', '--c-warn-soft', 4.5],
  ['--c-sale', '--c-danger-soft', 4.5],
  ['--c-out', '--c-neutral-soft', 4.5],
  ...(['--c-info-soft', '--c-ok-soft', '--c-warn-soft', '--c-danger-soft', '--c-neutral-soft'] as const).map((bg): [string, string, number] => ['--c-ink', bg, 7]),
  // Hàng đã chọn ở Tồn kho (nền --c-info-soft): số âm / "Hết" màu đỏ và chữ phụ trên nền đó.
  ['--c-sale', '--c-info-soft', 4.5],
  ['--c-muted', '--c-info-soft', 4.5],
]

describe('bảng màu sáng (tokens.css)', () => {
  it.each(PAIRS)('%s trên %s đạt %s:1', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
  })
})

const moduleCss = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === 'admin' ? [] : moduleCss(p)
    return e.name.endsWith('.module.css') ? [p] : []
  })

describe('màu chỉ lấy từ token', () => {
  it('CSS module của trang bán hàng không viết mã hex', () => {
    const offenders = moduleCss(SRC).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((line, i) => (/#[0-9a-f]{3,8}\b/i.test(line.replace(/\/\*.*?\*\//g, '')) ? [`${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`] : [])),
    )
    expect(offenders).toEqual([])
  })
})
