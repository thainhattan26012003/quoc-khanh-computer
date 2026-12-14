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
          <div style={{ background: 'var(--c-surface)', borderRadius: 'var(--radius-card)', padding: 16 }}>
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
    </div>
  )
}
