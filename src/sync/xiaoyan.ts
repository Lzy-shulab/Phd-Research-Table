import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

// Older workbenches already skip journal.* control records. This non-UUID suffix
// cannot be mistaken for a journal lookup. One short-lived slot per sync account.
export const chatSlot = 'journal.xiaoyan-v1'
export const chatWaitMs = 40_000
export const chatTurnMs = 6 * 60_000
export const chatTextLimit = 12_000
export const chatHistoryLimit = 16_000
const key = z.string().length(88)
const sealed = z.string().min(40).max(800_000)
const packet = z.discriminatedUnion('state', [
  z.object({ state: z.literal('hello'), key }),
  z.object({ state: z.literal('ready'), key }),
  z.object({ state: z.literal('question'), body: sealed }),
  z.object({ state: z.literal('thinking') }),
  z.object({ state: z.literal('partial'), body: sealed }),
  z.object({ state: z.literal('answer'), body: sealed }),
  z.object({
    state: z.literal('error'),
    reason: z.enum(['login', 'install', 'timeout', 'failed', 'disabled'])
  }),
  z.object({ state: z.literal('closed') })
])
export type ChatPacket = z.infer<typeof packet>
export type ChatFailure = Extract<ChatPacket, { state: 'error' }>['reason']
export const questionSchema = z
  .object({
    text: z.string().trim().min(1).max(chatTextLimit),
    history: z
      .array(z.object({ question: z.string(), answer: z.string() }).strict())
      .max(8)
      .refine(
        (items) =>
          items.reduce((total, item) => total + item.question.length + item.answer.length, 0) <=
          chatHistoryLimit
      )
  })
  .strict()
export type ChatQuestion = z.infer<typeof questionSchema>
export type ChatRow = { request: string; revision: number; at: number; packet: ChatPacket }
export function isChatRow(row: { kind: string; record_id: string }) {
  return row.kind === 'checkin' && row.record_id === chatSlot
}
const record = z.object({
  kind: z.literal('checkin'),
  record_id: z.literal(chatSlot),
  revision: z.number().int().positive(),
  updated_at: z.string(),
  payload: z.object({ id: z.literal(chatSlot), request: z.uuid(), packet })
})
export function chatRow(input: unknown): ChatRow | null {
  const parsed = record.safeParse(input)
  if (!parsed.success) return null
  const { updated_at, revision, payload } = parsed.data
  const at = Date.parse(updated_at)
  return Number.isFinite(at)
    ? { request: payload.request, packet: payload.packet, at, revision }
    : null
}
export function liveChat(row: ChatRow, now = Date.now()) {
  const { state } = row.packet
  if (state === 'closed' || state === 'error' || state === 'answer') return false
  return Math.abs(now - row.at) < chatWaitMs
}

export interface ChatChannel {
  read(signal?: AbortSignal): Promise<ChatRow | null>
  write(
    request: string,
    revision: number,
    packet: ChatPacket,
    signal?: AbortSignal
  ): Promise<ChatRow | null>
}

export class SyncChatChannel implements ChatChannel {
  constructor(private client: SupabaseClient) {}
  async read(signal?: AbortSignal) {
    const query = this.client
      .from('research_sync_records')
      .select('kind,record_id,payload,revision,updated_at')
      .eq('kind', 'checkin')
      .eq('record_id', chatSlot)
      .limit(1)
    if (signal) query.abortSignal(signal)
    const { data, error } = await query
    if (error) throw error
    if (!data?.length) return null
    const row = chatRow(data[0])
    if (!row) throw new Error('小研的连接信息无法读取，请更新两端应用。')
    return row
  }
  async write(request: string, revision: number, packet: ChatPacket, signal?: AbortSignal) {
    const query = this.client.rpc('research_sync_write', {
      p_kind: 'checkin',
      p_id: chatSlot,
      p_base_revision: revision,
      p_payload: { id: chatSlot, request, packet }
    })
    if (signal) query.abortSignal(signal)
    const { data, error } = await query
    if (error) throw error
    if (!data?.applied) return null
    const row = chatRow(data.record)
    if (!row || row.request !== request) throw new Error('没有收到小研的连接回执，请重试。')
    return row
  }
}

function encode(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}
function decode(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
}

// Each turn negotiates a new key inside the account-scoped slot. No reusable
// secrets, plaintext questions or answers enter the regular sync payloads.
export async function chatKeys() {
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' }
  const pair = await crypto.subtle.generateKey(algorithm, false, ['deriveKey'])
  return {
    publicKey: encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    async connect(peer: string, request: string) {
      const publicKey = await crypto.subtle.importKey('raw', decode(peer), algorithm, false, [])
      const secret = await crypto.subtle.deriveKey(
        { name: 'ECDH', public: publicKey },
        pair.privateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      )
      const encoder = new TextEncoder()
      const params = (iv: Uint8Array<ArrayBuffer>, state: string) => ({
        name: 'AES-GCM',
        iv,
        additionalData: encoder.encode(request + '/' + state)
      })
      return {
        async seal(state: string, value: string) {
          const iv = crypto.getRandomValues(new Uint8Array(12))
          const ciphertext = await crypto.subtle.encrypt(
            params(iv, state),
            secret,
            encoder.encode(value)
          )
          const result = new Uint8Array(iv.length + ciphertext.byteLength)
          result.set(iv)
          result.set(new Uint8Array(ciphertext), iv.length)
          return encode(result)
        },
        async open(state: string, value: string) {
          const bytes = decode(value)
          const plaintext = await crypto.subtle.decrypt(
            params(bytes.slice(0, 12), state),
            secret,
            bytes.slice(12)
          )
          return new TextDecoder().decode(plaintext)
        }
      }
    }
  }
}

export function chatPause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    signal.addEventListener('abort', done, { once: true })
  })
}
