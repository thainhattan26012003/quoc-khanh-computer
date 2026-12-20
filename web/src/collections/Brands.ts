import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidateBrandAfterChange, revalidateBrandAfterDelete } from '@/hooks/revalidateBrand'
import { loggedIn } from './access'

export const Brands: CollectionConfig = {
  slug: 'brands',
  labels: { singular: 'Hãng', plural: 'Hãng' },
  admin: { group: 'Hàng hóa', useAsTitle: 'name' },
  access: { read: () => true, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidateBrandAfterChange], afterDelete: [revalidateBrandAfterDelete] },
  fields: [
    { name: 'name', label: 'Tên', type: 'text', required: true },
    { name: 'slug', label: 'Đường dẫn', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'logo', label: 'Logo', type: 'upload', relationTo: 'media' },
  ],
}
