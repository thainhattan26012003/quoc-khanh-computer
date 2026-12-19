import { commitTransaction, createLocalReq, initTransaction, killTransaction, type PayloadRequest } from 'payload'

/**
 * Runs `fn` in a transaction of its own: a fresh local req with the caller's user and context, committed when
 * `fn` resolves and rolled back when it throws. Every Payload call inside `fn` must pass `txReq`.
 */
export async function inTransaction<T>(req: PayloadRequest, fn: (txReq: PayloadRequest) => Promise<T>): Promise<T> {
  const txReq = await createLocalReq({ user: req.user ?? undefined, context: { ...req.context } }, req.payload)
  await initTransaction(txReq)
  try {
    const out = await fn(txReq)
    await commitTransaction(txReq)
    return out
  } catch (e) {
    await killTransaction(txReq)
    throw e
  }
}
