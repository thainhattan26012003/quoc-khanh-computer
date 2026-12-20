import {
  CaretRight,
  ChatCircleDots,
  ClipboardText,
  Coins,
  Package,
  Prohibit,
  Receipt,
  Warning,
} from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { qty } from '@/components/staff/ui'
import type { Todo } from '@/lib/staff/todo'

import styles from '../Overview.module.css'

type Item = {
  key: string
  tone: 'info' | 'warn' | 'danger'
  icon: ReactNode
  href: string
  text: ReactNode
}

const b = (n: number) => <b>{qty(n)}</b>

/** Danh sách việc tồn đọng; việc có số 0 không hiện. */
function itemsOf(t: Todo, now: Date): Item[] {
  // Như loadTodo: đơn 7 ngày qua chưa báo được qua Zalo.
  const weekAgo = encodeURIComponent(new Date(now.getTime() - 7 * 86400_000).toISOString())
  const items: (Item | false)[] = [
    t.newOrders > 0 && {
      key: 'orders',
      tone: 'info',
      icon: <Receipt />,
      href: '/admin/collections/orders?where[status][equals]=new',
      text: <>{b(t.newOrders)} đơn mới chờ xác nhận</>,
    },
    t.draftVouchers > 0 && {
      key: 'drafts',
      tone: 'warn',
      icon: <ClipboardText />,
      href: '/admin/kho/phieu?status=draft',
      text: <>{b(t.draftVouchers)} phiếu kho nháp chưa ghi sổ</>,
    },
    t.lowStock > 0 && {
      key: 'low',
      tone: 'warn',
      icon: <Package />,
      href: '/admin/kho/ton-kho?filter=low',
      text: <>{b(t.lowStock)} mã sắp hết</>,
    },
    t.outOfStock > 0 && {
      key: 'out',
      tone: 'danger',
      icon: <Prohibit />,
      href: '/admin/kho/ton-kho?filter=out',
      text: <>{b(t.outOfStock)} mã hết hàng</>,
    },
    t.negativeStock > 0 && {
      key: 'negative',
      tone: 'danger',
      icon: <Warning />,
      href: '/admin/kho/ton-kho?filter=negative',
      text: <>{b(t.negativeStock)} mã tồn âm cần kiểm lại</>,
    },
    t.costMissing > 0 && {
      key: 'cost',
      tone: 'warn',
      icon: <Coins />,
      href: '/admin/kho/ton-kho?filter=no-cost',
      text: <>{b(t.costMissing)} mã có tồn nhưng chưa có giá vốn</>,
    },
    t.notifyFailed > 0 && {
      key: 'notify',
      tone: 'danger',
      icon: <ChatCircleDots />,
      href:
        '/admin/collections/orders?where[and][0][notifyStatus][in][0]=failed' +
        '&where[and][0][notifyStatus][in][1]=email_only' +
        `&where[and][1][createdAt][greater_than_equal]=${weekAgo}`,
      text: <>{b(t.notifyFailed)} đơn 7 ngày qua chưa báo được qua Zalo</>,
    },
  ]
  return items.filter((x): x is Item => x !== false)
}

/** Khối "Việc hôm nay": mỗi việc là một câu, bấm ra danh sách đã lọc. */
export function TodoStrip({ todo, now }: { todo: Todo; now: Date }) {
  const items = itemsOf(todo, now)
  return (
    <section className={`${styles.panel} ${styles.todo}`} aria-labelledby="ov-todo-h">
      <div className={styles.panelHead}>
        <h2 id="ov-todo-h">Việc hôm nay</h2>
      </div>
      {items.length === 0 ? (
        <p className={styles.todoEmpty}>Không có việc tồn đọng.</p>
      ) : (
        <ul className={styles.todoList}>
          {items.map((it) => (
            <li key={it.key}>
              <Link href={it.href} className={styles.todoLink}>
                <span className={`${styles.todoIcon} ${styles[it.tone]}`} aria-hidden="true">
                  {it.icon}
                </span>
                <span className={styles.todoText}>{it.text}</span>
                <CaretRight className={styles.chev} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
