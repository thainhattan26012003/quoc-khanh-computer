import type Anthropic from '@anthropic-ai/sdk'

import type { Channel } from '../types'

const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object' as const, properties, required, additionalProperties: false })

const common: Anthropic.Beta.BetaTool[] = [
	{
		name: 'search_products',
		description: 'Tìm sản phẩm của cửa hàng theo tên, mã hoặc hãng. Trả về tên, mã, giá, tình trạng và link. Giá và tình trạng chỉ lấy từ đây.',
		input_schema: obj({ query: { type: 'string', description: 'Từ khóa tìm, ví dụ "ram 8gb"' } }, ['query']),
		strict: true,
	},
	{
		name: 'shop_info',
		description: 'Lấy địa chỉ, hotline và giờ mở cửa của cửa hàng.',
		input_schema: obj({}, []),
		strict: true,
	},
	{
		name: 'hand_off',
		description: 'Chuyển hội thoại cho nhân viên cửa hàng khi không tự trả lời được.',
		input_schema: obj({ reason: { type: 'string', description: 'Lý do ngắn gọn' } }, ['reason']),
		strict: true,
	},
]

const commentOnly: Anthropic.Beta.BetaTool[] = [
	{
		name: 'private_reply',
		description: 'Trả lời công khai ngắn dưới bình luận và nhắn riêng cho người bình luận để tư vấn thêm.',
		input_schema: obj(
			{ public_text: { type: 'string', description: 'Câu trả lời công khai, ngắn' }, private_text: { type: 'string', description: 'Tin nhắn riêng gửi khách' } },
			['public_text', 'private_text'],
		),
		strict: true,
	},
	{
		name: 'skip',
		description: 'Không trả lời bình luận này (chỉ gắn tên bạn bè, chỉ biểu tượng cảm xúc, quảng cáo rác).',
		input_schema: obj({}, []),
		strict: true,
	},
]

export function toolsFor(channel: Channel): Anthropic.Beta.BetaTool[] {
	return channel === 'comment' ? [...common, ...commentOnly] : common
}
