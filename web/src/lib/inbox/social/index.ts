import { SocialApiError, type SocialApi } from './types'
import { createZernioApi } from './zernio'

export * from './types'
export { classifyError, parseZernioEvent, verifyZernioSignature } from './zernio'

export function getSocialApi(): SocialApi {
	const apiKey = process.env.ZERNIO_API_KEY
	if (!apiKey) {
		const fail = async (): Promise<never> => {
			throw new SocialApiError('not_configured', null, null, 'Thiếu ZERNIO_API_KEY')
		}
		return { sendMessage: fail, replyToComment: fail, privateReply: fail }
	}
	return createZernioApi({ apiKey, baseUrl: process.env.ZERNIO_API_BASE || undefined })
}

export function humanAgentEnabled(): boolean {
	return process.env.ZERNIO_HUMAN_AGENT === '1'
}
