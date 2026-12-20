// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LedgerExportButton, LedgerExportNotice } from '@/components/staff/views/ledger/LedgerExport'

afterEach(cleanup)

const HREF = '/api/staff/export/so-kho?from=2026-12-01&to=2026-12-21'

// Ngưỡng hạ xuống 2 để giả lập 20.000 dòng.
describe('Tải Excel ở Sổ kho', () => {
  it('quá ngưỡng: nút bị khóa, trỏ tới thông báo giải thích', () => {
    render(
      <>
        <LedgerExportButton total={3} href={HREF} limit={2} />
        <LedgerExportNotice total={3} limit={2} />
      </>,
    )
    const btn = screen.getByRole('button', { name: 'Tải Excel' })
    expect((btn as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('link', { name: 'Tải Excel' })).toBeNull()
    const note = document.getElementById(btn.getAttribute('aria-describedby') ?? '')
    expect(note?.textContent).toBe('Kỳ này có 3 dòng, quá 2 dòng nên không tải Excel được. Chọn kỳ ngắn hơn hoặc lọc theo sản phẩm, lý do.')
    expect(screen.getByRole('status').textContent).toContain('quá 2 dòng')
  })

  it('đúng ngưỡng: liên kết tải file, không có thông báo', () => {
    render(
      <>
        <LedgerExportButton total={2} href={HREF} limit={2} />
        <LedgerExportNotice total={2} limit={2} />
      </>,
    )
    const link = screen.getByRole('link', { name: 'Tải Excel' })
    expect(link.getAttribute('href')).toBe(HREF)
    expect(link.hasAttribute('download')).toBe(true)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('mặc định ngưỡng 20.000 như endpoint', () => {
    render(<LedgerExportButton total={20_001} href={HREF} />)
    expect((screen.getByRole('button', { name: 'Tải Excel' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
