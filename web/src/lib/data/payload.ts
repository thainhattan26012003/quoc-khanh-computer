import config from '@payload-config'
import { getPayload } from 'payload'

/** Public reads use overrideAccess: false with no user, so drafts and samples obey the access rules. */
export async function getPublicPayload() {
  return getPayload({ config })
}
