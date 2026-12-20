/** Hàm nhỏ dùng chung của src/lib/staff khi đọc CSDL: dòng SQL, tham chiếu Payload. Chỉ dùng ở server. */
import { sql } from '@payloadcms/db-postgres/drizzle'

/** Một dòng kết quả `db.execute`. */
export type Row = Record<string, unknown>
/** Quan hệ Payload ở depth 0 (id) hoặc đã nạp (`{ id }`). */
export type Ref = number | { id: number } | null | undefined

export const idOf = (ref: Ref): number | null => (ref == null ? null : typeof ref === 'object' ? ref.id : ref)
export const numOrNull = (v: unknown) => (v == null ? null : Number(v))
export const strOrNull = (v: unknown) => (v == null || v === '' ? null : String(v))
/** Cột thời điểm thành chuỗi ISO UTC có mili giây (như Payload trả). */
export const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
