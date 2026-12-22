export type Channel = 'messenger' | 'comment' | 'web'
export type ConvStatus = 'bot' | 'waiting' | 'done'
export type Sender = 'customer' | 'bot' | 'staff_inbox' | 'staff_app'

export const convKey = (channel: Channel, externalId: string) => `${channel}:${externalId}`
