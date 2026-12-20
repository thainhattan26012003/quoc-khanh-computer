'use client'

import { useMemo, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { Dialog } from '@/components/staff/ui/Dialog'
import { qty } from '@/components/staff/ui/fmt'
import type { VoucherType } from '@/lib/inventory/voucherTypes'
import { parsePastedLines, type PastedLine } from '@/lib/staff/pasteLines'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import { isPriced } from './editorState'
import styles from './VoucherEditor.module.css'

/** "Dán từ Excel": mỗi dòng `SKU <tab> số lượng [<tab> đơn giá]`; xem trước số dòng thêm và từng dòng lỗi rồi mới thêm. */
export function PasteDialog({ open, onClose, type, index, onAdd }: { open: boolean; onClose: () => void; type: VoucherType; index: ProductIndexItem[]; onAdd: (lines: PastedLine[]) => void }) {
  const [text, setText] = useState('')
  const result = useMemo(() => (text.trim() ? parsePastedLines(text, type, index) : { lines: [], errors: [] }), [text, type, index])
  const n = result.lines.length
  const m = result.errors.length
  const priced = isPriced(type)

  const close = () => {
    setText('')
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Dán từ Excel"
      footer={
        <>
          <Button onClick={close}>Bỏ</Button>
          <Button
            variant="primary"
            disabled={!n}
            onClick={() => {
              onAdd(result.lines)
              close()
            }}
          >
            {n ? `Thêm ${qty(n)} dòng` : 'Thêm dòng'}
          </Button>
        </>
      }
    >
      <p className={styles.small}>
        Chép các cột SKU, Số lượng{priced ? ', Đơn giá' : ''} trong Excel rồi dán vào ô dưới. Dòng tiêu đề tự bỏ qua. Mã đã có trên phiếu thì lấy số theo bản dán.
      </p>
      <textarea
        className={styles.pasteArea}
        aria-label="Nội dung dán từ Excel"
        spellCheck={false}
        placeholder={priced ? 'SKU\tSố lượng\tĐơn giá\nG304-BK\t10\t620.000' : 'SKU\tSố lượng\nG304-BK\t10'}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div aria-live="polite">
        {text.trim() !== '' && (
          <>
            <p className={styles.impact}>
              Thêm {qty(n)} dòng{m ? `, ${qty(m)} dòng lỗi` : ''}
            </p>
            {m > 0 && (
              <div className={styles.miniWrap}>
                <table className={styles.mini}>
                  <caption className={styles.sr}>Dòng lỗi</caption>
                  <thead>
                    <tr>
                      <th scope="col">Dòng</th>
                      <th scope="col">Lỗi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((e) => (
                      <tr key={e.row}>
                        <td className={styles.num}>{e.row}</td>
                        <td className={styles.neg}>{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
