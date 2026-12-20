// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BarChart, Combobox, DataTable, StatTile, Tabs, VoucherStatus, VoucherTypeChip, type Column } from '@/components/staff/ui'

afterEach(cleanup)

type Row = { id: number; code: string; total: number }
const columns: Column<Row>[] = [
  { key: 'code', header: 'Số phiếu', cell: (r) => r.code },
  { key: 'docDate', header: 'Ngày', sortable: true, cell: () => '20/12/2026' },
  { key: 'total', header: 'Tổng cộng', align: 'right', sortable: true, cell: (r) => String(r.total) },
]
const sort = { key: 'docDate', dir: 'desc' as const, hrefFor: (k: string) => `?sort=${k}` }

describe('DataTable', () => {
  it('có caption, khung cuộn có tên, cột số căn phải, cột đang sắp có aria-sort', () => {
    render(<DataTable columns={columns} rows={[{ id: 1, code: 'NM-2612-0007', total: 5 }]} rowKey={(r) => r.id} caption="Danh sách phiếu kho" empty="Trống" sort={sort} />)
    const table = screen.getByRole('table', { name: 'Danh sách phiếu kho' })
    expect(table.querySelector('caption')?.textContent).toBe('Danh sách phiếu kho')
    const region = screen.getByRole('region', { name: 'Danh sách phiếu kho' })
    expect(region.getAttribute('tabindex')).toBe('0')

    const headers = within(table).getAllByRole('columnheader')
    const total = headers[2]
    expect(total.getAttribute('data-align')).toBe('right')
    expect(total.className).toMatch(/right/)
    const totalCell = within(table).getAllByRole('cell')[2]
    expect(totalCell.className).toMatch(/right/)

    expect(headers[1].getAttribute('aria-sort')).toBe('descending')
    expect(headers[2].hasAttribute('aria-sort')).toBe(false)
    expect(within(headers[2]).getByRole('link').getAttribute('href')).toBe('?sort=total')
  })

  it('không có dòng nào thì hiện nội dung empty', () => {
    render(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} caption="Phiếu" empty={<p>Chưa có phiếu nào.</p>} />)
    expect(screen.getByText('Chưa có phiếu nào.')).toBeTruthy()
    expect(screen.getByText('Chưa có phiếu nào.').closest('td')?.getAttribute('colspan')).toBe('3')
  })

  it('rowHref biến ô đầu thành liên kết mở dòng', () => {
    render(<DataTable columns={columns} rows={[{ id: 7, code: 'NM-2612-0007', total: 5 }]} rowKey={(r) => r.id} rowHref={(r) => `/admin/kho/phieu/${r.id}`} caption="Phiếu" empty="Trống" />)
    expect(screen.getByRole('link', { name: 'NM-2612-0007' }).getAttribute('href')).toBe('/admin/kho/phieu/7')
  })
})

describe('StatTile', () => {
  it('chênh lệch âm khi tăng mới tốt: chữ "−4%", tên truy cập nói "giảm"', () => {
    render(<StatTile label="Lãi gộp" value="9.140.000₫" delta={{ pct: -0.04, goodWhen: 'up' }} href="/admin/bao-cao" />)
    expect(screen.getByText('−4%')).toBeTruthy()
    const link = screen.getByRole('link')
    expect(link.textContent).toContain('−4%')
    expect(screen.getByRole('link', { name: /giảm/i })).toBe(link)
    expect(link.querySelector('[data-good="false"]')).not.toBeNull()
  })

  it('kỳ trước không có số liệu thì nói rõ, không có mũi tên', () => {
    render(<StatTile label="Doanh thu" value="0₫" delta={{ pct: null, goodWhen: 'up' }} />)
    expect(screen.getByText('Kỳ trước không có số liệu')).toBeTruthy()
  })
})

describe('Tabs', () => {
  it('đặt aria-current="page" đúng mục, các mục là liên kết thật', () => {
    const items = [
      { key: 'all', label: 'Tất cả', href: '?status=all', count: 214 },
      { key: 'draft', label: 'Nháp', href: '?status=draft', count: 2 },
      { key: 'posted', label: 'Đã ghi sổ', href: '?status=posted' },
    ]
    render(<Tabs items={items} active="draft" label="Trạng thái phiếu" />)
    const nav = screen.getByRole('navigation', { name: 'Trạng thái phiếu' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'page', null])
    expect(links[1].getAttribute('href')).toBe('?status=draft')
    expect(links[1].textContent).toContain('2')
  })
})

describe('VoucherStatus, VoucherTypeChip', () => {
  it('trạng thái đã ghi sổ hiện chữ "Đã ghi sổ"', () => {
    render(<VoucherStatus status="posted" />)
    expect(screen.getByText('Đã ghi sổ')).toBeTruthy()
  })

  it('loại phiếu hiện mã và tên', () => {
    const { container } = render(<VoucherTypeChip type="purchase" />)
    expect(container.textContent).toBe('NM · Nhập mua')
  })
})

type Product = { id: number; sku: string; name: string }
const products: Product[] = [
  { id: 1, sku: 'G304-BK', name: 'Chuột không dây Logitech G304 Lightspeed' },
  { id: 2, sku: 'K120', name: 'Bàn phím Logitech K120 USB' },
  { id: 3, sku: 'AK3068B-PLUS', name: 'Bàn phím cơ Akko 3068B Plus' },
  { id: 4, sku: 'CLOUD2-RD', name: 'Tai nghe HyperX Cloud II đỏ' },
  { id: 5, sku: 'MZ-V8V500', name: 'SSD Samsung 980 500GB NVMe' },
]

function renderCombobox(onPick = vi.fn()) {
  render(
    <Combobox<Product>
      items={products}
      keys={['sku', 'name']}
      toLabel={(p) => `${p.sku} ${p.name}`}
      render={(p) => (
        <span>
          {p.sku} {p.name}
        </span>
      )}
      onPick={onPick}
      placeholder="Gõ SKU hoặc tên"
      label="Thêm sản phẩm"
    />,
  )
  return { input: screen.getByRole('combobox', { name: 'Thêm sản phẩm' }), onPick }
}

describe('Combobox', () => {
  it('gõ "g304" lọc ra đúng mục; ↓ rồi Enter gọi onPick', () => {
    const { input, onPick } = renderCombobox()
    fireEvent.change(input, { target: { value: 'g304' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0].textContent).toContain('G304-BK')
    expect(input.getAttribute('aria-expanded')).toBe('true')

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(products[0])
    expect((input as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('gõ không dấu "chuot" khớp "Chuột"', () => {
    const { input } = renderCombobox()
    fireEvent.change(input, { target: { value: 'chuot' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining('Chuột không dây')])
  })

  it('Esc đóng danh sách và xóa chữ', () => {
    const { input } = renderCombobox()
    fireEvent.change(input, { target: { value: 'bàn phím' } })
    expect(within(screen.getByRole('listbox')).getAllByRole('option').length).toBe(2)
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect((input as HTMLInputElement).value).toBe('')
  })
})

describe('BarChart', () => {
  it('có <details> "Xem dạng bảng" chứa bảng đủ số dòng', () => {
    const data = [
      { label: '01/12', a: 4_200_000, b: 800_000 },
      { label: '02/12', a: 0, b: 0 },
      { label: '03/12', a: 6_100_000, b: -150_000 },
    ]
    const { container } = render(<BarChart data={data} aLabel="Doanh thu" bLabel="Lãi gộp" format={(n) => `${n}₫`} summary="Doanh thu và lãi gộp theo ngày" />)
    const details = container.querySelector('details')
    expect(details?.querySelector('summary')?.textContent).toBe('Xem dạng bảng')
    const table = within(details as HTMLElement).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(data.length + 1)
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Thời gian', 'Doanh thu', 'Lãi gộp'])
    expect(screen.getByRole('group', { name: 'Doanh thu và lãi gộp theo ngày' })).toBeTruthy()
    // Một cột chỉ có một trục y: nhãn đơn vị nói rõ.
    expect(container.textContent).toContain('triệu ₫')
  })
})
