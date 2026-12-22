import type { Channel } from './types'

export const disclosure = (brand: string) => `Dạ, em là trợ lý tự động của ${brand || 'cửa hàng'}.`
export const HANDOFF_TEXT = 'Dạ, em đã chuyển câu hỏi cho nhân viên cửa hàng. Anh/chị chờ một chút, cửa hàng sẽ trả lời sớm ạ.'
export const WEB_HANDOFF_TEXT = 'Dạ, câu này anh/chị nhắn Zalo cửa hàng giúp em nhé. Em đã chép sẵn câu hỏi, anh/chị chỉ cần dán vào.'
export const WEB_NIGHT_TEXT = 'Trợ lý tự động nghỉ từ 0 giờ đến 5 giờ sáng. Anh/chị nhắn Zalo cửa hàng, sáng mai cửa hàng trả lời ạ.'
export const WEB_LIMIT_TEXT = 'Trợ lý tự động đang quá tải. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_OFF_TEXT = 'Trợ lý tự động đang tạm tắt. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_WELCOME = 'Dạ, em là trợ lý tự động của cửa hàng. Anh/chị cần tìm linh kiện gì ạ?'
/** Dòng dưới tên khung chat trên web: khách biết đang nói với máy và chat được lưu, xử lý bằng AI. */
export const WEB_AI_NOTICE = 'Trợ lý tự động. Nội dung trò chuyện được lưu và xử lý bằng AI.'
/** Chủ dán đúng câu này vào tin vắng mặt hẹn giờ của Meta Business Suite. Tin trang gửi có đúng chữ này là tin vắng mặt (ingest.ts). */
export const AWAY_MESSAGE ='Cửa hàng đã nhận tin nhắn. Từ 0 giờ đến 5 giờ sáng cửa hàng nghỉ, sáng mai cửa hàng trả lời anh/chị ạ.'

/** Tên kênh hiện cho người: trong tin báo bố và trên màn Hộp thư. */
export const CHANNEL_LABEL: Record<Channel, string> = {
	messenger: 'Messenger',
	comment: 'Bình luận',
	web: 'Chat web',
}

const REASON_LABEL = new Map<string, string>([
	['khong_co_chu', 'khách gửi ảnh hoặc sticker'],
	['het_gio', 'bot trả lời quá lâu'],
	['tu_choi', 'bot từ chối trả lời'],
	['qua_dai', 'câu trả lời quá dài'],
	['qua_nhieu_buoc', 'bot cần quá nhiều bước'],
	['khong_co_cau_tra_loi', 'bot không có câu trả lời'],
	['khac', 'lỗi khác'],
	['loi_bot', 'bot gặp lỗi'],
	['outside_window', 'quá thời gian Meta cho phép trả lời'],
	['quota', 'hết lượt gửi miễn phí của Zernio'],
	['temporary', 'Zernio lỗi tạm thời'],
	['not_configured', 'chưa cấu hình Zernio'],
	['private_reply_used', 'đã nhắn riêng bình luận này'],
	['other', 'Zernio báo lỗi'],
	['khach_nhan_them', 'khách nhắn thêm khi bot đang trả lời'],
	['binh_luan_tiep', 'khách bình luận tiếp sau khi bot đã trả lời'],
	['nhan_rieng_loi', 'nhắn riêng cho khách bị lỗi'],
	['nhan_rieng_khong_duoc', 'không nhắn riêng được bình luận này'],
])

/** Mã lý do chuyển người sang chữ tiếng Việt. Lý do tự do (bot ghi qua công cụ hand_off) giữ nguyên. */
export function reasonLabel(reason: string): string {
	return REASON_LABEL.get(reason) ?? reason
}

export const notifyText = (o: { channelLabel: string; name: string | null; text: string; reason: string; url: string }) =>
	`Hộp thư (${o.channelLabel}): ${o.name ?? 'Khách'} cần người trả lời. Lý do: ${o.reason}. Tin: "${o.text.slice(0, 160)}". Mở: ${o.url}`
