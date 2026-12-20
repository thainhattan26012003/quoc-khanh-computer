import { LogoMark } from '@/components/store/LogoMark'

/**
 * Dấu logo nhỏ ở góc thanh trên, dẫn về Tổng quan (admin.components.graphics.Icon). Chỗ đó chỉ rộng bằng một biểu
 * tượng nên chỉ có dấu; tên cửa hàng nằm trong aria-label.
 */
export function AdminIcon() {
  return (
    <span className="qk-icon" role="img" aria-label="Quốc Khánh Computer">
      <LogoMark className="qk-logo__mark" />
    </span>
  )
}
