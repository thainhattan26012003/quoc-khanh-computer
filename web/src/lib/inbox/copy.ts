export const disclosure = (brand: string) => `Dạ, em là trợ lý tự động của ${brand || 'cửa hàng'}.`
export const HANDOFF_TEXT = 'Dạ, em đã chuyển câu hỏi cho nhân viên cửa hàng. Anh/chị chờ một chút, cửa hàng sẽ trả lời sớm ạ.'
export const WEB_HANDOFF_TEXT = 'Dạ, câu này anh/chị nhắn Zalo cửa hàng giúp em nhé. Em đã chép sẵn câu hỏi, anh/chị chỉ cần dán vào.'
export const WEB_NIGHT_TEXT = 'Trợ lý tự động nghỉ từ 0 giờ đến 5 giờ sáng. Anh/chị nhắn Zalo cửa hàng, sáng mai cửa hàng trả lời ạ.'
export const WEB_LIMIT_TEXT = 'Trợ lý tự động đang quá tải. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_OFF_TEXT = 'Trợ lý tự động đang tạm tắt. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_WELCOME = 'Dạ, em là trợ lý tự động của cửa hàng. Anh/chị cần tìm linh kiện gì ạ?'
export const AWAY_MESSAGE = 'Cửa hàng đã nhận tin nhắn. Từ 0 giờ đến 5 giờ sáng cửa hàng nghỉ, sáng mai cửa hàng trả lời anh/chị ạ.'
export const notifyText = (o: { channelLabel: string; name: string | null; text: string; reason: string; url: string }) =>
	`Hộp thư (${o.channelLabel}): ${o.name ?? 'Khách'} cần người trả lời. Lý do: ${o.reason}. Tin: "${o.text.slice(0, 160)}". Mở: ${o.url}`
