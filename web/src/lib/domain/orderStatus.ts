import type { OrderStatus, StockEffect } from './types'

/** The one label map for order statuses: admin select, one-tap buttons and customer pages. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'Mới',
  confirmed: 'Đã chốt',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
}

export const ORDER_STATUS_OPTIONS = (Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((value) => ({
  label: ORDER_STATUS_LABEL[value],
  value,
}))

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

/** A transfer QR is offered only before the order ships; never once it is shipping, completed or cancelled. */
export function awaitsPayment(s: OrderStatus): boolean {
  return s === 'new' || s === 'confirmed'
}

export function nextStatus(s: OrderStatus): OrderStatus | null {
  switch (s) {
    case 'new':
      return 'confirmed'
    case 'confirmed':
      return 'shipping'
    case 'shipping':
      return 'completed'
    default:
      return null
  }
}

export function stockEffect(from: OrderStatus, to: OrderStatus): StockEffect {
  if (!canTransition(from, to)) return 'none'
  if (from === 'new' && to === 'confirmed') return 'deduct'
  if (to === 'cancelled' && (from === 'confirmed' || from === 'shipping')) return 'restore'
  return 'none'
}
