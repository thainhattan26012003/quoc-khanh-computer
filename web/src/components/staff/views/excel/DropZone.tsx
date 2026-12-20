'use client'

import { UploadSimple } from '@phosphor-icons/react/dist/ssr'
import { useId, useRef, useState, type DragEvent, type RefObject } from 'react'

import styles from '../Excel.module.css'

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')

/**
 * Vùng thả file (H10): kéo file vào thì viền cam, nền --c-soft; đang tải có thanh chạy. Ô `input[type=file]` vẫn nằm
 * trong trang (ẩn bằng độ mờ, không bằng display) để chọn file bằng bàn phím và trình đọc màn hình đọc được nhãn.
 */
export function DropZone({
  label,
  busyText,
  fileName,
  onFile,
  inputRef,
}: {
  /** Tên của ô chọn file cho trình đọc màn hình, vd. "Chọn file Excel: Sản phẩm". */
  label: string
  /** Có chữ thì đang tải: hiện chữ này và thanh tiến trình, bỏ qua file mới. */
  busyText: string | null
  fileName: string | null
  onFile: (file: File) => void
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  const hintId = useId()
  const [over, setOver] = useState(false)
  // dragenter/dragleave nổ cả khi đi qua phần tử con: đếm để biết lúc nào thật sự rời vùng.
  const depth = useRef(0)
  const busy = busyText !== null

  const leave = () => {
    depth.current = 0
    setOver(false)
  }

  return (
    <label
      className={[styles.drop, over && !busy ? styles.over : '', busy ? styles.busy : ''].filter(Boolean).join(' ')}
      data-testid="drop-zone"
      onClick={(e) => {
        if (busy) e.preventDefault()
      }}
      onDragEnter={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current += 1
        setOver(true)
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = busy ? 'none' : 'copy'
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setOver(false)
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        leave()
        const file = e.dataTransfer.files[0]
        if (file && !busy) onFile(file)
      }}
    >
      <input
        ref={inputRef}
        className={styles.fileInput}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-label={label}
        aria-describedby={hintId}
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Xóa để chọn lại đúng file đó (sau khi sửa) vẫn nổ change.
          e.target.value = ''
          if (file && !busy) onFile(file)
        }}
      />
      <UploadSimple className={styles.dropIcon} aria-hidden="true" />
      <b className={styles.dropTitle}>{busyText ?? (over ? 'Thả để tải lên' : 'Thả file vào đây')}</b>
      <small id={hintId} className={styles.dropHint}>
        {fileName && !busy ? `Đã chọn ${fileName}. Bấm để chọn file khác.` : 'hoặc bấm để chọn file .xlsx, tối đa 5MB'}
      </small>
      {busy && <span className={styles.progress} role="progressbar" aria-label={busyText} />}
    </label>
  )
}
