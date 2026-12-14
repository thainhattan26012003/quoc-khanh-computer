/** Postgres pool size: DATABASE_POOL_MAX as an integer >= 1, else 10. Builds set a low cap (many prerender workers). */
export function resolvePoolMax(raw: string | undefined, fallback = 10): number {
  const n = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(n) ? Math.max(1, n) : fallback
}
