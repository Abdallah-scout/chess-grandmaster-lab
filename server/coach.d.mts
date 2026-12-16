import type { IncomingMessage, ServerResponse } from 'node:http'
export function coachMiddleware(): (req: IncomingMessage, res: ServerResponse, next: () => void) => void
export function allowed(req: { headers: Record<string, string | undefined> }): boolean
export function config(env?: Record<string, string | undefined>): { configured: boolean; provider: string | null; model: string | null }
export function buildMessages(b: Record<string, unknown>): { role: string; content: string }[]
