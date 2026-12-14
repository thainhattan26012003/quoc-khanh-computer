'use client'

import { createContext, useContext, type ReactNode } from 'react'

/** The few public settings that client components need (Zalo button). */
export type ClientSettings = { zaloPhone: string; zaloGreeting: string; ownerDisplayName: string }

const Ctx = createContext<ClientSettings>({ zaloPhone: '', zaloGreeting: '', ownerDisplayName: '' })

export function StoreSettingsProvider({ value, children }: { value: ClientSettings; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStoreSettings(): ClientSettings {
  return useContext(Ctx)
}
