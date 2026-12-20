'use client'

import { CaretDown, Plus } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

import { Button, VoucherTypeChip } from '@/components/staff/ui'
import { VOUCHER_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'

import styles from '../VoucherList.module.css'

/** Một dòng giải thích ngắn cho từng loại phiếu (kế hoạch mục 4.7b), dưới nhãn loại (`NM · Nhập mua`). */
const HELP: Record<VoucherType, string> = {
  opening: 'Số lượng và giá vốn lúc bắt đầu dùng kho',
  purchase: 'Hàng về từ nhà cung cấp, có hóa đơn',
  purchase_return: 'Trả lại hàng đã nhập, theo phiếu nhập gốc',
  customer_return: 'Hàng khách trả lại, theo đơn hàng gốc',
  write_off: 'Hàng hỏng, mất, không bán được nữa',
  stocktake: 'Đặt tồn theo số đếm thực tế',
}

const TYPES = Object.keys(VOUCHER_TYPES) as VoucherType[]

/**
 * Nút "Tạo phiếu" mở menu 6 loại phiếu (mẫu ARIA menu button). Mở bằng chuột: menu nở ra từ nút (H6: scale .97 + mờ,
 * 140ms); mở bằng bàn phím: hiện ngay và tiêu điểm vào dòng đầu. ↑ ↓ Home End để chọn, Esc đóng và trả tiêu điểm về nút.
 */
export function NewVoucherMenu() {
  const [open, setOpen] = useState(false)
  const [animate, setAnimate] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const focusFirst = useRef(false)
  const menuId = useId()

  const items = () => [...(menu.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? [])]
  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) wrap.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }

  useEffect(() => {
    if (!open) return
    if (focusFirst.current) items()[0]?.focus()
    focusFirst.current = false
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    // Mở bằng chuột thì tiêu điểm còn ở nút: Esc ở bất cứ đâu cũng đóng menu (trong menu do onMenuKey lo).
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || menu.current?.contains(e.target as Node)) return
      setOpen(false)
      wrap.current?.querySelector<HTMLButtonElement>('button')?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  const onMenuKey = (e: KeyboardEvent) => {
    const list = items()
    const i = list.indexOf(document.activeElement as HTMLAnchorElement)
    const go = (n: number) => {
      e.preventDefault()
      list[(n + list.length) % list.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={wrap} className={styles.menuWrap}>
      <Button
        variant="primary"
        icon={<Plus />}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={(e) => {
          // detail 0: mở bằng Enter/Space. Thao tác bằng bàn phím không có hoạt ảnh.
          const byKey = e.detail === 0
          setAnimate(!byKey)
          focusFirst.current = byKey
          setOpen((o) => !o)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setAnimate(false)
            focusFirst.current = true
            setOpen(true)
          }
        }}
      >
        Tạo phiếu
        <CaretDown className={styles.caret} aria-hidden="true" />
      </Button>
      <div
        ref={menu}
        id={menuId}
        role="menu"
        aria-label="Tạo phiếu"
        hidden={!open}
        className={[styles.menu, animate ? styles.menuAnim : ''].filter(Boolean).join(' ')}
        onKeyDown={onMenuKey}
      >
        {TYPES.map((t) => (
          <Link
            key={t}
            role="menuitem"
            href={`/admin/kho/phieu/moi?type=${t}`}
            className={styles.menuItem}
            tabIndex={-1}
            onClick={() => setOpen(false)}
          >
            <VoucherTypeChip type={t} />
            <small className={styles.menuHelp}>{HELP[t]}</small>
          </Link>
        ))}
      </div>
    </div>
  )
}
