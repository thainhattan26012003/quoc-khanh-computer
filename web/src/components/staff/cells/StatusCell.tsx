import type { DefaultServerCellComponentProps } from 'payload'

import { StatusBadge, type Tone } from '@/components/staff/ui'

/**
 * Ô trạng thái ở danh sách Payload: huy hiệu có chữ (nhãn lấy từ lựa chọn của trường select) và màu theo `tones`
 * (khai báo ở collection qua `clientProps`). Giá trị không có trong `tones` dùng màu trung tính.
 */
export function StatusCell({ cellData, field, tones = {} }: DefaultServerCellComponentProps & { tones?: Record<string, Tone> }) {
  if (typeof cellData !== 'string' || cellData === '') return null
  const options = 'options' in field ? field.options : []
  const option = options.find((o) => (typeof o === 'string' ? o : o.value) === cellData)
  const label = option && typeof option === 'object' && typeof option.label === 'string' ? option.label : cellData
  return <StatusBadge tone={tones[cellData] ?? 'neutral'}>{label}</StatusBadge>
}
