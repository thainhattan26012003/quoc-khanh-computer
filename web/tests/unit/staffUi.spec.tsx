// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BarChart, Button, Combobox, DataTable, money, StatTile, Tabs, VoucherStatus, VoucherTypeChip, type Column } from '@/components/staff/ui'
import { BarChartView } from '@/components/staff/ui/BarChartView'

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

  it('mặc định giới hạn chiều cao khung (tiêu đề dính), capHeight={false} thì không', () => {
    const { rerender } = render(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} caption="Phiếu" empty="Trống" />)
    expect(screen.getByRole('region', { name: 'Phiếu' }).className).toMatch(/capped/)
    rerender(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} caption="Phiếu" empty="Trống" capHeight={false} />)
    expect(screen.getByRole('region', { name: 'Phiếu' }).className).not.toMatch(/capped/)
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

describe('DataTable cột dính', () => {
  type P = { id: number; sku: string; name: string }
  const cols: Column<P>[] = [
    { key: 'pick', header: <input type="checkbox" aria-label="Chọn mọi mã trên trang" />, width: '56px', cell: (r) => <input type="checkbox" aria-label={`Chọn ${r.sku}`} /> },
    { key: 'sku', header: 'SKU', cell: (r) => r.sku },
    { key: 'name', header: 'Tên hàng', cell: (r) => r.name },
  ]
  const rows = [{ id: 3, sku: 'G304-BK', name: 'Chuột G304' }]

  it('stickyCols={2}: khóa hai cột, cột đầu rộng cố định, liên kết hàng nằm ở cột không dính đầu tiên', () => {
    render(<DataTable columns={cols} rows={rows} rowKey={(r) => r.id} rowHref={(r) => `/the-kho/${r.id}`} caption="Tồn" empty="Trống" stickyCols={2} />)
    const table = screen.getByRole('table', { name: 'Tồn' })
    expect(table.className).toMatch(/sticky2/)
    expect(table.className).toMatch(/sticky\b|sticky_/)
    expect(table.style.getPropertyValue('--sticky-first')).toBe('56px')
    // Tiêu đề cột là ReactNode: ô chọn cả trang nằm trong tiêu đề.
    expect(within(screen.getAllByRole('columnheader')[0]).getByRole('checkbox', { name: 'Chọn mọi mã trên trang' })).toBeTruthy()
    const cells = within(table).getAllByRole('cell')
    expect(cells[0].firstElementChild?.className).toMatch(/fixedCell/)
    expect(within(cells[2]).getByRole('link').getAttribute('href')).toBe('/the-kho/3')
    expect(within(cells[1]).queryByRole('link')).toBeNull()
    expect(within(cells[0]).queryByRole('link')).toBeNull()
  })

  it('mặc định không đổi: không khóa cột, liên kết ở ô đầu; stickyFirst khóa một cột, liên kết ở ô thứ hai', () => {
    const { rerender } = render(<DataTable columns={cols} rows={rows} rowKey={(r) => r.id} rowHref={(r) => `/the-kho/${r.id}`} caption="Tồn" empty="Trống" />)
    let table = screen.getByRole('table', { name: 'Tồn' })
    expect(table.className).not.toMatch(/sticky/)
    expect(table.style.getPropertyValue('--sticky-first')).toBe('')
    expect(within(within(table).getAllByRole('cell')[0]).getByRole('link')).toBeTruthy()
    rerender(<DataTable columns={cols} rows={rows} rowKey={(r) => r.id} rowHref={(r) => `/the-kho/${r.id}`} caption="Tồn" empty="Trống" stickyFirst />)
    table = screen.getByRole('table', { name: 'Tồn' })
    expect(table.className).toMatch(/sticky/)
    expect(table.className).not.toMatch(/sticky2/)
    const cells = within(table).getAllByRole('cell')
    expect(cells[0].firstElementChild?.className ?? '').not.toMatch(/fixedCell/)
    expect(within(cells[1]).getByRole('link')).toBeTruthy()
  })
})

describe('Button', () => {
  it('href + download: liên kết tải file (Link không chặn cú bấm)', () => {
    render(
      <Button href="/api/staff/export/ton-kho" download prefetch={false}>
        Tải Excel
      </Button>,
    )
    expect(screen.getByRole('link', { name: 'Tải Excel' }).hasAttribute('download')).toBe(true)
  })

  it('có href: là liên kết, giữ onClick, data-* và aria-*', () => {
    const onClick = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <Button href="/admin/kho/phieu" onClick={onClick} data-testid="mo" aria-describedby="giai-thich">
        Phiếu kho
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Phiếu kho' })
    expect(link.getAttribute('href')).toBe('/admin/kho/phieu')
    expect(link.getAttribute('data-testid')).toBe('mo')
    expect(link.getAttribute('aria-describedby')).toBe('giai-thich')
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('busy: khóa nút', () => {
    render(<Button busy>Lưu nháp</Button>)
    const b = screen.getByRole('button', { name: 'Lưu nháp' }) as HTMLButtonElement
    expect(b.disabled).toBe(true)
    expect(b.getAttribute('aria-busy')).toBe('true')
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

function renderCombobox(onPick = vi.fn(), items: Product[] = products, exact?: (q: string) => Product | undefined) {
  render(
    <Combobox<Product>
      exact={exact}
      items={items}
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

    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(products[0])
    expect((input as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('nhiều kết quả: ↓ sang mục 2, ↓ nữa quay về mục 1, ↑ vòng xuống mục cuối, Enter lấy mục đang chọn', () => {
    const { input, onPick } = renderCombobox()
    fireEvent.change(input, { target: { value: 'logitech' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options).toHaveLength(2)
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input.getAttribute('aria-activedescendant')).toBe(options[1].id)
    expect(options[1].getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(input.getAttribute('aria-activedescendant')).toBe(options[1].id)

    const second = products.find((p) => options[1].textContent?.includes(p.sku))
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith(second)
  })

  it('gõ không dấu "chuot" khớp "Chuột"', () => {
    const { input } = renderCombobox()
    fireEvent.change(input, { target: { value: 'chuot' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining('Chuột không dây')])
  })

  it('có `exact`: gõ đúng SKU thì Enter lấy đúng mã đó dù mã gần giống xếp trên', () => {
    const near: Product[] = [
      { id: 10, sku: 'T7-AB-10', name: 'Hàng số 10' },
      { id: 1, sku: 'T7-AB-1', name: 'Hàng số 1' },
      { id: 11, sku: 'T7-AB-11', name: 'Hàng số 11' },
    ]
    const exact = (q: string) => near.find((p) => p.sku.toLowerCase() === q.toLowerCase())
    const { input, onPick } = renderCombobox(vi.fn(), near, exact)
    fireEvent.change(input, { target: { value: 't7-ab-1' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options[0].textContent).toContain('T7-AB-1 ')
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(near[1])
  })

  it('có `exact`, không khớp đúng: chưa chọn mục nào, Enter không lấy; ↓ chọn rồi Enter mới lấy', () => {
    const exact = (q: string) => products.find((p) => p.sku === q)
    const { input, onPick } = renderCombobox(vi.fn(), products, exact)
    fireEvent.change(input, { target: { value: 'logitech' } })
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(input.getAttribute('aria-activedescendant')).toBeNull()
    expect(options.every((o) => o.getAttribute('aria-selected') === 'false')).toBe(true)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledTimes(1)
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

/** Tìm phần tử đầu tiên có `type` trong cây phần tử React (không render). */
function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findElement(n, type)
      if (hit) return hit
    }
    return null
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null
  if (node.type === type) return node
  return findElement(node.props.children as ReactNode, type)
}

/** Đường dẫn tới mọi hàm trong một giá trị: props qua ranh giới server → client không được có hàm. */
function functionPaths(v: unknown, path = 'props'): string[] {
  if (typeof v === 'function') return [path]
  if (Array.isArray(v)) return v.flatMap((x, i) => functionPaths(x, `${path}[${i}]`))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => functionPaths(x, `${path}.${k}`))
  return []
}

describe('BarChart', () => {
  it('là server component: gọi format tại server, phần client chỉ nhận chuỗi và số', () => {
    const data = [
      { label: '01/12', a: 4_200_000, b: 800_000, prev: 3_000_000 },
      { label: '02/12', a: 6_100_000, b: -150_000, prev: 5_000_000 },
    ]
    // Gọi thẳng như React Server Components gọi một server component: không có cha client, không render DOM.
    const tree = BarChart({ data, aLabel: 'Doanh thu', bLabel: 'Lãi gộp', format: money, summary: 'Doanh thu theo ngày' })
    const view = findElement(tree, BarChartView)
    expect(view).not.toBeNull()
    expect(functionPaths(view!.props)).toEqual([])
    expect(() => structuredClone(view!.props)).not.toThrow()

    const props = view!.props as unknown as { data: { aText: string; bText?: string; prevText?: string }[]; ticks: { text: string }[] }
    expect(props.data[0]).toMatchObject({ aText: money(4_200_000), bText: money(800_000), prevText: money(3_000_000) })
    expect(props.data[1].bText).toBe('−150.000₫')
    expect(props.ticks.map((t) => t.text)).toEqual(['−2', '0', '2', '4', '6', '8'])

    render(tree)
    expect(screen.getByRole('img', { name: `01/12: Doanh thu ${money(4_200_000)}, Lãi gộp ${money(800_000)}, Kỳ trước ${money(3_000_000)}` })).toBeTruthy()
    expect(screen.getByText('triệu ₫')).toBeTruthy()
  })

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
