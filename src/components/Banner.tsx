import type { ReactNode } from 'react'

export function Banner({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return <div className={`banner banner-${kind}`} role={kind === 'info' ? 'status' : 'alert'}>{children}</div>
}
