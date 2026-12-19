'use client'

import { useState, type CSSProperties, type FormEvent } from 'react'

type RowMsg = { row: number; message: string }
type Result = { updated: number; created: number; errors: RowMsg[]; warnings?: RowMsg[] }

const button: CSSProperties = {
  display: 'inline-block',
  padding: '10px 18px',
  borderRadius: 'var(--radius-btn)',
  border: '1px solid var(--c-border)',
  background: 'var(--c-accent)',
  color: 'var(--c-on-accent)',
  fontWeight: 600,
  fontSize: 15,
  cursor: 'pointer',
  textDecoration: 'none',
}

type VoucherKind = 'opening' | 'stocktake'
type VoucherResult = { id: number; lines: number }

const KINDS: { type: VoucherKind; title: string; hint: string; sample: string }[] = [
  { type: 'opening', title: 'Tồn đầu kỳ', hint: 'Điền Số lượng và Giá nhập (chưa VAT) từng mã; ô số lượng để trống thì bỏ qua mã đó.', sample: 'ton-dau-ky-mau.xlsx' },
  { type: 'stocktake', title: 'Kiểm kê', hint: 'Điền Số đếm thực tế; ô để trống thì không kiểm mã đó.', sample: 'kiem-ke-mau.xlsx' },
]

/** One block: download the template, upload it back, get a draft voucher to open in the admin. */
function VoucherBlock({ type, title, hint, sample }: (typeof KINDS)[number]) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<VoucherResult | null>(null)
  const [errors, setErrors] = useState<RowMsg[]>([])
  const [failure, setFailure] = useState<string | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setDone(null)
    setErrors([])
    setFailure(null)
    try {
      const res = await fetch('/api/inventory-vouchers/import', { method: 'POST', body: new FormData(e.currentTarget), credentials: 'same-origin' })
      const body = await res.json()
      if (res.ok) setDone(body as VoucherResult)
      else if (Array.isArray(body.errors)) setErrors(body.errors as RowMsg[])
      else setFailure(body.message ?? 'Không nhập được file')
    } catch {
      setFailure('Mất kết nối, thử lại sau')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section style={{ display: 'grid', gap: 12, borderTop: '1px solid var(--c-border)', paddingTop: 24 }}>
      <h2 style={{ fontSize: 18, margin: 0 }}>{title}</h2>
      <p style={{ margin: 0, color: 'var(--c-muted)' }}>{hint}</p>
      <div>
        <a href={`/api/inventory-vouchers/template?type=${type}`} download={sample} style={button}>
          Tải file mẫu
        </a>
      </div>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <input type="hidden" name="type" value={type} />
        <label style={{ display: 'grid', gap: 4 }}>
          <span>File .xlsx đã điền</span>
          <input type="file" name="file" accept=".xlsx" required />
        </label>
        <div>
          <button type="submit" disabled={busy} style={{ ...button, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Đang tạo phiếu…' : 'Tải lên và tạo phiếu nháp'}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {failure && <p style={{ color: 'var(--c-error)', margin: 0 }}>{failure}</p>}
        {errors.length > 0 && (
          <div>
            <p style={{ margin: 0, color: 'var(--c-error)', fontWeight: 600 }}>Chưa tạo phiếu. Sửa {errors.length} lỗi rồi tải lại:</p>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--c-error)' }}>
              {errors.map((er, i) => (
                <li key={i}>
                  Dòng {er.row}: {er.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {done && (
          <p style={{ margin: 0 }}>
            Đã tạo phiếu nháp {done.lines} dòng.{' '}
            <a href={`/admin/collections/inventory-vouchers/${done.id}`} style={{ fontWeight: 600 }}>
              Mở phiếu nháp
            </a>
          </p>
        )}
      </div>
    </section>
  )
}

export function ExcelPanel() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    setFailure(null)
    try {
      const res = await fetch('/api/products/import', { method: 'POST', body: new FormData(e.currentTarget), credentials: 'same-origin' })
      const body = await res.json()
      if (!res.ok) setFailure(body.message ?? 'Không nhập được file')
      else setResult(body as Result)
    } catch {
      setFailure('Mất kết nối, thử lại sau')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div aria-live="polite">
        {failure && <p style={{ color: 'var(--c-error)', margin: 0 }}>{failure}</p>}
        {result && (
          <div style={{ background: 'var(--c-canvas)', borderRadius: 'var(--radius-card)', padding: 16 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>
              Đã cập nhật {result.updated}, tạo mới {result.created}, lỗi {result.errors.length}
            </p>
            {result.errors.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--c-error)' }}>
                {result.errors.map((er, i) => (
                  <li key={i}>
                    Dòng {er.row}: {er.message}
                  </li>
                ))}
              </ul>
            )}
            {(result.warnings?.length ?? 0) > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--c-muted)' }}>
                {result.warnings!.map((w, i) => (
                  <li key={i}>
                    Dòng {w.row} (cảnh báo): {w.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div>
        <a href="/api/products/export" download="san-pham.xlsx" style={button}>
          Tải file Excel sản phẩm
        </a>
      </div>

      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>File .xlsx</span>
          <input type="file" name="file" accept=".xlsx" required />
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" name="createMissing" value="1" />
          <span>Tạo mới nếu chưa có</span>
        </label>
        <div>
          <button type="submit" disabled={busy} style={{ ...button, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Đang nhập…' : 'Tải lên và nhập'}
          </button>
        </div>
      </form>

      {KINDS.map((k) => (
        <VoucherBlock key={k.type} {...k} />
      ))}
    </div>
  )
}
