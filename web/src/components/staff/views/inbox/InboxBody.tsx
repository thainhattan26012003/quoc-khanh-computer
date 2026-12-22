import Link from 'next/link'

import { EmptyState, FilterBar, PageHeader, Pagination, StatusBadge, dmyHm, qty } from '@/components/staff/ui'
import { loadInboxList, parseInboxQuery, type InboxQuery, type InboxRow } from '@/lib/inbox/staffRead'
import type { StaffCtx } from '@/lib/staff/view'

import { AutoRefresh } from './AutoRefresh'
import styles from './Inbox.module.css'
import { ATTACHMENT_TEXT, CHANNEL_LABEL, NO_NAME, STATUS_BADGE } from './labels'
import { ThreadPanel } from './ThreadPanel'

const BASE = '/admin/hop-thu'
const LAST_MAX = 80

/** URL của danh sách với bộ lọc đang chọn, kèm hội thoại đang mở (`id`) nếu có. Bỏ giá trị mặc định cho gọn. */
function hrefOf(q: InboxQuery, id?: number): string {
  const p = new URLSearchParams()
  if (q.channel) p.set('kenh', q.channel)
  if (q.status) p.set('trang-thai', q.status)
  if (q.page > 1) p.set('trang', String(q.page))
  if (id !== undefined) p.set('id', String(id))
  return p.size ? `${BASE}?${p}` : BASE
}

/** `?id=` của hội thoại đang mở: số nguyên dương 1–9 chữ số, ngoài ra coi như không mở. */
function threadIdOf(raw: string | undefined): number | null {
  return raw && /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null
}

/** Dòng tin cuối: tối đa 80 ký tự; tin của bot hay của mình có chữ đứng trước để biết khách đã được trả lời chưa. */
function lastLine(r: InboxRow): string {
  if (!r.lastSender) return ''
  const chars = Array.from(r.lastText?.trim() || ATTACHMENT_TEXT)
  const text = chars.length > LAST_MAX ? `${chars.slice(0, LAST_MAX).join('').trimEnd()}…` : chars.join('')
  const who = r.lastSender === 'customer' ? '' : r.lastSender === 'bot' ? 'Bot: ' : 'Bạn: '
  return `${who}${text}`
}

/**
 * Nội dung màn Hộp thư (trong <Suspense> của view Inbox): bộ lọc kênh và trạng thái, danh sách hội thoại (chờ người
 * trước), và luồng tin của hội thoại `?id=`. Từ 900px danh sách bên trái, luồng tin bên phải; hẹp hơn thì đang mở hội
 * thoại chỉ hiện luồng tin, có link "← Hộp thư" về danh sách. Chỉ dựng sau `staffCtx`.
 */
export async function InboxBody({ ctx }: { ctx: StaffCtx }) {
  const q = parseInboxQuery(ctx.sp)
  const id = threadIdOf(ctx.sp.id)
  const data = await loadInboxList(ctx.payload, q)
  const active = (q.channel ? 1 : 0) + (q.status ? 1 : 0)

  return (
    <div className={styles.page} data-thread={id !== null ? '' : undefined}>
      <div className={styles.head}>
        <PageHeader title="Hộp thư" description={`${qty(data.total)} hội thoại${active > 0 ? ' khớp bộ lọc' : ''}`} />
      </div>
      <div className={styles.filters}>
        <FilterBar resetHref={BASE} active={active}>
          <label>
            Kênh
            <select name="kenh" defaultValue={q.channel ?? ''}>
              <option value="">Tất cả</option>
              <option value="messenger">Messenger</option>
              <option value="comment">Bình luận</option>
              <option value="web">Chat web</option>
            </select>
          </label>
          <label>
            Trạng thái
            <select name="trang-thai" defaultValue={q.status ?? ''}>
              <option value="">Tất cả</option>
              <option value="waiting">Chờ người</option>
              <option value="bot">Bot đang trả lời</option>
              <option value="done">Xong</option>
            </select>
          </label>
        </FilterBar>
      </div>
      <div className={styles.split}>
        <section className={styles.list} aria-label="Danh sách hội thoại">
          {data.rows.length === 0 ? (
            active > 0 || q.page > 1 ? (
              <EmptyState title="Không có hội thoại nào khớp bộ lọc này." body="Đổi bộ lọc hoặc xóa lọc để xem các hội thoại khác." />
            ) : (
              <EmptyState
                title="Chưa có hội thoại nào."
                body="Tin nhắn Messenger, bình luận Facebook và chat trên web sẽ hiện ở đây khi khách nhắn tới."
              />
            )
          ) : (
            <ul className={styles.rows}>
              {data.rows.map((r) => {
                const badge = STATUS_BADGE[r.status]
                return (
                  <li key={r.id}>
                    <Link
                      href={hrefOf(q, r.id)}
                      className={styles.row}
                      aria-current={r.id === id ? 'true' : undefined}
                      prefetch={false}
                    >
                      <span className={styles.rowTop}>
                        <span className={styles.name}>{r.customerName ?? NO_NAME}</span>
                        <time className={styles.time} dateTime={r.lastAt}>
                          {dmyHm(r.lastAt)}
                        </time>
                      </span>
                      <span className={styles.rowMeta}>
                        <span>{CHANNEL_LABEL[r.channel]}</span>
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                      </span>
                      {r.lastSender && <span className={styles.last}>{lastLine(r)}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {data.total > data.pageSize && (
            <Pagination
              page={q.page}
              pageSize={data.pageSize}
              total={data.total}
              unit="hội thoại"
              hrefFor={(p) => hrefOf({ ...q, page: p }, id ?? undefined)}
            />
          )}
        </section>
        <div className={styles.thread}>
          {id !== null ? (
            <>
              <Link href={hrefOf(q)} className={styles.back} prefetch={false}>
                ← Hộp thư
              </Link>
              <ThreadPanel key={id} id={id} />
            </>
          ) : (
            <div className={styles.panel}>
              <EmptyState title="Chưa mở hội thoại nào." body="Bấm một hội thoại trong danh sách để xem tin nhắn và trả lời." />
            </div>
          )}
        </div>
      </div>
      <AutoRefresh />
    </div>
  )
}
