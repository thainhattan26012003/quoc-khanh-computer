/**
 * The e2e seed skips product photos (no network). scripts/e2e-prepare.ts gives these two sample products generated
 * photos, so the card's one-photo and several-photo cases are testable. Everything else stays photo-less.
 */
export const GALLERY = {
  one: { sku: 'CBL-009', name: 'Cáp Ugreen VGA to HDMI converter', photos: 1 },
  three: { sku: 'CAM-001', name: 'Webcam Logitech C270 HD', photos: 3 },
} as const
