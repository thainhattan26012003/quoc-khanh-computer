import { LogoMark } from '@/components/store/LogoMark'

/** Logo trên trang đăng nhập (admin.components.graphics.Logo): dấu logo màu gốc + tên cửa hàng. */
export function AdminLogo() {
  return (
    <span className="qk-logo" role="img" aria-label="Quốc Khánh Computer">
      <LogoMark className="qk-logo__mark" />
      <span className="qk-logo__name">Quốc Khánh Computer</span>
    </span>
  )
}
