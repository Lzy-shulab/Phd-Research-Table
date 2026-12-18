import { createClient, type SupportedStorage, type SupabaseClient } from '@supabase/supabase-js'
import {
  cloudConfig,
  syncKinds,
  type CloudRecord,
  type SyncKind,
  type SyncPayload
} from '../shared/cloud-sync'
import type { SyncRemote } from './engine'
import { cloudFetch } from './request'
import { isJournalRow, journalRow, pendingJournal, type JournalRequest } from './journal'
import { chatRow, isChatRow, liveChat, type ChatRow } from './xiaoyan'

export function syncError(error: unknown) {
  const message =
    error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error)
  if (/invalid login credentials/i.test(message))
    return '邮箱或密码不正确。请使用为科研便签创建的同步账号。'
  if (/email not confirmed/i.test(message))
    return '同步账号尚未确认，请在 Supabase 的 Users 中确认该用户。'
  if (/schema cache|PGRST202|PGRST205|42P01/.test(message))
    return '云端尚未初始化，请先在 Supabase SQL Editor 运行 init.sql。'
  if (/fetch|network|timeout|abort/i.test(message))
    return '当前网络无法访问云端，请检查应用联网权限，或切换 Wi-Fi/移动数据后重试。'
  return message
}
export function createSyncClient(
  storage: SupportedStorage,
  request: typeof fetch = cloudFetch,
  autoRefreshToken = true
) {
  return createClient(cloudConfig.url, cloudConfig.publishableKey, {
    auth: {
      storage,
      storageKey: 'research-sync-session',
      persistSession: true,
      autoRefreshToken,
      detectSessionInUrl: false
    },
    global: { fetch: request }
  })
}
// The original server accepts six kinds. Use reserved prefixes only on the
// wire so existing projects need no SQL migration. Both stores use distinct kinds.
const reportKinds = ['stipend', 'submission', 'english'] as const
function toWire(kind: SyncKind, id: string, payload: SyncPayload | null) {
  if (!reportKinds.some((name) => name === kind)) return { kind, id, payload }
  const key = kind + '.' + id
  return { kind: 'checkin', id: key, payload: payload === null ? null : { ...payload, id: key } }
}

export function asCloudRecord(input: unknown): CloudRecord {
  const row = input as CloudRecord
  if (
    !row ||
    !syncKinds.includes(row.kind) ||
    typeof row.record_id !== 'string' ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 1 ||
    !(row.payload === null || typeof row.payload === 'object')
  )
    throw new Error('云端返回了无法识别的同步记录。')
  const kind =
    row.kind === 'checkin' && reportKinds.find((name) => row.record_id.startsWith(name + '.'))
  if (kind) {
    const id = row.record_id.slice(kind.length + 1)
    if (row.payload && (!('id' in row.payload) || row.payload.id !== row.record_id))
      throw new Error(
        { stipend: '科研津贴', submission: '投稿进度', english: '英语学习' }[kind] +
          '的记录编号不一致。'
      )
    return {
      ...row,
      kind,
      record_id: id,
      payload: row.payload && ({ ...row.payload, id } as SyncPayload)
    }
  }
  return row
}
export class SupabaseRemote implements SyncRemote {
  readonly journalRequests: JournalRequest[] = []
  chatHello: ChatRow | null = null
  constructor(private client: SupabaseClient) {}
  async list() {
    this.journalRequests.length = 0
    this.chatHello = null
    const result: CloudRecord[] = []
    // One ordered read covers all months and tabs. Continue by the two-column key
    // for larger libraries, so an insertion cannot displace the next page.
    let cursor: { kind: string; record_id: string } | undefined
    for (;;) {
      let query = this.client
        .from('research_sync_records')
        .select('kind,record_id,payload,revision,updated_at')
      if (cursor) {
        const { kind, record_id } = cursor
        query = query.or(`kind.gt.${kind},and(kind.eq.${kind},record_id.gt.${record_id})`)
      }
      const { data, error } = await query.order('kind').order('record_id').limit(500)
      if (error) throw error
      const rows = data ?? []
      for (const row of rows) {
        if (isChatRow(row)) {
          const hello = chatRow(row)
          if (hello?.packet.state === 'hello' && liveChat(hello)) this.chatHello = hello
        } else if (!isJournalRow(row)) result.push(asCloudRecord(row))
        else {
          const request = journalRow(row)
          if (request && pendingJournal(request)) this.journalRequests.push(request)
        }
      }
      if (rows.length < 500) break
      cursor = rows.at(-1)!
    }
    return result
  }
  async write(kind: SyncKind, id: string, revision: number, payload: SyncPayload | null) {
    const wire = toWire(kind, id, payload)
    const { data, error } = await this.client.rpc('research_sync_write', {
      p_kind: wire.kind,
      p_id: wire.id,
      p_base_revision: revision,
      p_payload: wire.payload
    })
    if (error) throw error
    return {
      applied: data.applied === true,
      record: data.record ? asCloudRecord(data.record) : null
    }
  }
}
