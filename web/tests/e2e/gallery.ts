/**
 * The e2e seed skips product photos (no network). scripts/e2e-prepare.ts gives these two sample products generated
 * photos (`e2e-gallery-<n>-<test db>.webp`: specs match the `e2e-gallery-<n>-` prefix), so the card's one-photo and
 * several-photo cases are testable. Everything else stays photo-less, apart from
 * the PCs of PC_PHOTO_TIERS below.
 */
export const GALLERY = {
  one: { sku: 'CBL-009', name: 'Cáp Ugreen VGA to HDMI converter', photos: 1 },
  three: { sku: 'CAM-001', name: 'Webcam Logitech C270 HD', photos: 3 },
} as const

/**
 * Prebuilt PCs (by price tier) that e2e-prepare gives a generated case photo, named `e2e-gallery-pc-<tier>-<test db>.webp`: the home
 * Build PC picker then has two photos to crossfade between. The other tiers stay photo-less (frame and icon).
 */
export const PC_PHOTO_TIERS = [10, 20] as const
