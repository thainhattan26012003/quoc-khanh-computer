import sharp from 'sharp'

const MAX_BYTES = 5_000_000
const SIZE = 1000

export type NormalizedImage = { data: Buffer; mimetype: 'image/webp'; name: string; size: number }

/**
 * Downloads a product image (https only, image/* only, ≤ 5 MB) and re-encodes it with sharp
 * into a 1000×1000 WebP on a white background. Re-encoding also strips anything that isn't pixels.
 */
export async function fetchProductImage(url: string, baseName: string): Promise<NormalizedImage> {
  const u = new URL(url)
  if (u.protocol !== 'https:') throw new Error('chỉ nhận https')
  const res = await fetch(u, {
    signal: AbortSignal.timeout(20_000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; qk-sample-seed)' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!type.startsWith('image/')) throw new Error(`không phải ảnh (${type || 'không rõ'})`)
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > MAX_BYTES) throw new Error('ảnh quá 5 MB')
  const raw = Buffer.from(await res.arrayBuffer())
  if (raw.length > MAX_BYTES) throw new Error('ảnh quá 5 MB')
  const data = await normalizeImage(raw)
  return { data, mimetype: 'image/webp', name: `${baseName}.webp`, size: data.length }
}

export async function normalizeImage(raw: Buffer): Promise<Buffer> {
  return sharp(raw, { limitInputPixels: 50_000_000 })
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize(SIZE, SIZE, { fit: 'contain', background: '#ffffff' })
    .webp({ quality: 82 })
    .toBuffer()
}
