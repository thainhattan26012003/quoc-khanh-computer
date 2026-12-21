import type { VoucherType } from '@/lib/inventory/voucherTypes'

/**
 * Một dòng giải thích ngắn cho từng loại phiếu (kế hoạch mục 4.7b): dưới nhãn loại trong menu "Tạo phiếu" và trong
 * trang chọn loại phiếu (`/admin/kho/phieu/moi` không có hoặc sai `type`). Một nguồn để hai nơi không lệch nhau.
 */
export const VOUCHER_TYPE_HELP: Record<VoucherType, string> = {
  opening: 'Số lượng và giá vốn lúc bắt đầu dùng kho',
  purchase: 'Hàng về từ nhà cung cấp, có hóa đơn',
  purchase_return: 'Trả lại hàng đã nhập, theo phiếu nhập gốc',
  customer_return: 'Hàng khách trả lại, theo đơn hàng gốc',
  write_off: 'Hàng hỏng, mất, không bán được nữa',
  stocktake: 'Đặt tồn theo số đếm thực tế',
}
