import { createHash } from 'node:crypto'

/** 16 ký tự đầu của sha256(ip + PAYLOAD_SECRET): nhận ra một IP lặp lại mà không lưu hay ghi log IP gốc. */
export const hashIp = (ip: string): string =>
	createHash('sha256')
		.update(ip + (process.env.PAYLOAD_SECRET ?? ''))
		.digest('hex')
		.slice(0, 16)
