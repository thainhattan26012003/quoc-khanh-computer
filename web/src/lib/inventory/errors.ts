/**
 * A refusal the user can act on (a locked day, a voucher already cancelled), with the HTTP status an endpoint
 * should answer with. Anything else thrown by the stock ledger is a bug or bad data and stays a plain Error.
 */
export class InventoryError extends Error {
  readonly status: 400 | 409

  constructor(status: 400 | 409, message: string) {
    super(message)
    this.name = 'InventoryError'
    this.status = status
  }
}
