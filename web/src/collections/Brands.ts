import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidateBrandAfterChange, revalidateBrandAfterDelete } from '@/hooks/revalidateBrand'
import { loggedIn } from './access'

export const Brands: CollectionConfig = {
  slug: 'brands',
  admin: { useAsTitle: 'name' },
  access: { read: () => true, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidateBrandAfterChange], afterDelete: [revalidateBrandAfterDelete] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'logo', type: 'upload', relationTo: 'media' },
  ],
}
