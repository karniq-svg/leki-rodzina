type Env = Record<string, string | undefined>
type Fetch = (url: string, init: RequestInit) => Promise<Response>
export function fillPlaceholders(sql: string, env: Env): string
export function applySqlFiles(files: string[], deps: { env: Env; fetch: Fetch; readFile: (f: string) => Promise<string>; log: (line: string) => void }): Promise<boolean>
export function authConfig(pagesUrl: string): Record<string, string | number>
export function configureAuth(deps: { env: Env; fetch: Fetch; log: (line: string) => void }): Promise<boolean>
