export type InboxEvent =
	| { type: 'message_in'; eventId: string; accountId: string; conversationExternalId: string; customerId: string | null; customerName: string | null; messageExternalId: string; text: string | null; hasAttachment: boolean; at: Date }
	| { type: 'message_out'; eventId: string; accountId: string; conversationExternalId: string; customerId: string | null; messageExternalId: string; text: string | null; sentVia: string | null; at: Date }
	| { type: 'comment'; eventId: string; accountId: string; commentId: string; rootCommentId: string; post: { platformPostId: string; content: string | null; permalink: string | null }; authorId: string; authorName: string | null; isOwner: boolean; text: string; at: Date }

export type SocialErrorKind = 'not_configured' | 'outside_window' | 'quota' | 'temporary' | 'private_reply_used' | 'other'

export class SocialApiError extends Error {
	constructor(
		readonly kind: SocialErrorKind,
		readonly status: number | null,
		readonly code: string | null,
		message: string,
	) {
		super(message)
		this.name = 'SocialApiError'
	}
}

export type SocialApi = {
	sendMessage(i: { conversationExternalId: string; text: string; idempotencyKey: string; humanAgent?: boolean }): Promise<{ messageExternalId: string }>
	replyToComment(i: { commentId: string; text: string; idempotencyKey: string }): Promise<{ commentId: string }>
	privateReply(i: { commentId: string; text: string; idempotencyKey: string }): Promise<{ messageExternalId: string }>
}
