import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

// A single request slot per paper, in the same account as the timeline.
// It cannot carry a URL, login information, arbitrary commands or page text.
// Without a saved connection, the user chooses a site in the desktop reader.
const prefix = 'journal.'
const states = [
  'requested',
  'reading',
  'reviewing',
  'closed',
  'ready',
  'unlinked',
  'verification',
  'failed',
  'conflict',
  'cancelled'
] as const
export type JournalState = (typeof states)[number]
const receipt = z
  .object({
    id: z.string(),
    request: z.uuid(),
    state: z.enum(states),
    mode: z.enum(['import', 'auto']).optional(),
    added: z.number().int().nonnegative().optional(),
    first: z.boolean().optional()
  })
  .strict()
type Payload = z.infer<typeof receipt>
export type JournalMode = Payload['mode']
export type JournalAnswer = Pick<Payload, 'added' | 'first'> & {
  state: Exclude<JournalState, 'reading' | 'reviewing' | 'requested' | 'cancelled'>
}
export type JournalRequest = { paper: string; revision: number; at: number; payload: Payload }
export function isJournalRow(row: { kind: string; record_id: string }) {
  return row.kind === 'checkin' && row.record_id.startsWith(prefix)
}
export function journalRow(row: unknown): JournalRequest | null {
  const parsed = z
    .object({
      kind: z.literal('checkin'),
      record_id: z.string(),
      revision: z.number().int().positive(),
      updated_at: z.string(),
      payload: receipt
    })
    .safeParse(row)
  if (!parsed.success) return null
  const r = parsed.data
  const paper = r.record_id.slice(prefix.length)
  const at = Date.parse(r.updated_at)
  if (
    !isJournalRow(r) ||
    r.payload.id !== r.record_id ||
    !z.uuid().safeParse(paper).success ||
    !Number.isFinite(at)
  )
    return null
  return { paper, revision: r.revision, at, payload: r.payload }
}
export function pendingJournal(request: JournalRequest, now = Date.now()) {
  return request.payload.state === 'requested' && Math.abs(now - request.at) < 35000
}

export class JournalChannel {
  constructor(private readonly client: SupabaseClient) {}
  private async write(payload: Payload, revision: number) {
    const { data, error } = await this.client.rpc('research_sync_write', {
      p_kind: 'checkin',
      p_id: payload.id,
      p_base_revision: revision,
      p_payload: payload
    })
    if (error) throw error
    const row = journalRow(data.record)
    if (!row) throw new Error('没有收到期刊同步回执，请重试。')
    return { row, applied: data.applied === true }
  }
  async start(paper: string, mode?: JournalMode) {
    const payload: Payload = {
      id: prefix + paper,
      request: crypto.randomUUID(),
      mode,
      state: 'requested'
    }
    const first = await this.write(payload, 0)
    if (first.applied) return first.row
    const existing = first.row
    if (
      pendingJournal(existing) ||
      (existing.payload.state === 'reviewing' && Math.abs(Date.now() - existing.at) < 600000) ||
      (existing.payload.state === 'reading' && Math.abs(Date.now() - existing.at) < 110000)
    )
      return existing
    const next = await this.write(payload, existing.revision)
    if (!next.applied) throw new Error('本稿件已有新的同步请求，请稍后再试。')
    return next.row
  }
  async update(
    request: JournalRequest,
    value: JournalAnswer | { state: 'reading' | 'reviewing' | 'cancelled' }
  ) {
    const result = await this.write(
      {
        id: request.payload.id,
        request: request.payload.request,
        mode: request.payload.mode,
        ...value
      },
      request.revision
    )
    return result.applied ? result.row : null
  }
  async read(request: JournalRequest, signal: AbortSignal) {
    const { data, error } = await this.client
      .from('research_sync_records')
      .select('kind,record_id,payload,revision,updated_at')
      .eq('kind', 'checkin')
      .eq('record_id', request.payload.id)
      .limit(1)
      .abortSignal(signal)
    if (error) throw error
    const row = journalRow(data?.[0])
    if (!row || row.payload.request !== request.payload.request)
      throw new Error('本次期刊同步已结束，请点更新查看进度。')
    return row
  }
}
