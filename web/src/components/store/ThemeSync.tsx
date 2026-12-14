'use client'

import { usePathname } from 'next/navigation'
import { useLayoutEffect } from 'react'

import { safeDecode } from '@/lib/domain/text'
import { findCategoryChain } from '@/lib/categoryPath'
import type { CategoryNode } from '@/lib/data/categories'

/**
 * Keeps html[data-theme] in step with the route: a category with `theme: 'dark'` sets it, every other page clears it.
 * Lives in the layout so it also clears the attribute when leaving a dark page before that page ever hydrated.
 * First paint is covered by the server-rendered `ThemeScript` on the category page.
 */
export function ThemeSync({ tree }: { tree: CategoryNode[] }) {
  const pathname = usePathname()
  useLayoutEffect(() => {
    const chain = findCategoryChain(tree, pathname.split('/').filter(Boolean).map((s) => safeDecode(s) ?? s))
    const dark = chain?.[chain.length - 1].theme === 'dark'
    const el = document.documentElement
    if (dark) el.dataset.theme = 'dark'
    else delete el.dataset.theme
  }, [pathname, tree])
  return null
}
