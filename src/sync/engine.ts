import {
  recordKey,
  type SubmissionProgress,
  type CloudRecord,
  type SyncConflict,
  type SyncKind,
  type SyncPayload
} from '../shared/cloud-sync'
import { parsePayload } from './validation'
import { combineEnglish } from '../domain/english-progress'

export interface SyncStore {
  records(): Record<string, SyncPayload>
  baseline(): Record<string, CloudRecord>
  remember(record: CloudRecord): Promise<void>
  apply(record: CloudRecord, expectedLocal?: SyncPayload | null): Promise<void>
  canWrite(kind: SyncKind): boolean
  authoritative?(kind: SyncKind): boolean
}
export interface SyncRemote {
  list(): Promise<CloudRecord[]>
  write(
    kind: SyncKind,
    id: string,
    revision: number,
    payload: SyncPayload | null
  ): Promise<{ applied: boolean; record: CloudRecord | null }>
}
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => equal(v, b[i]))
    )
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>
  const keys = Object.keys(left).filter((k) => left[k] !== undefined)
  return (
    keys.length === Object.keys(right).filter((k) => right[k] !== undefined).length &&
    keys.every((k) => equal(left[k], right[k]))
  )
}

// A journal can advance the submission on the desktop while the phone is
// offline. Preserve independent changes by stage ID and combine matching
// manual/website additions once, leaving the original same-day order intact.
type Stages = SubmissionProgress['stages']
function mergeStages(base: Stages, local: Stages, remote: Stages): Stages | null {
  const byId = (list: Stages, id: string) => list.find((stage) => stage.id === id)
  const result: Stages = []
  for (const stage of base) {
    const b = byId(local, stage.id),
      c = byId(remote, stage.id)
    if (!equal(b, stage) && !equal(c, stage) && !equal(b, c)) return null
    const next = equal(b, stage) ? c : b
    if (next) result.push(next)
  }
  // A historical event can precede a known stage on the *same* day. Reuse
  // the following stage as an anchor instead of placing every addition last.
  const additions = remote.filter((stage) => !byId(base, stage.id))
  for (const source of [remote, local]) {
    for (const [index, stage] of source.entries()) {
      if (byId(base, stage.id)) continue
      if (source === local) {
        const other = byId(additions, stage.id)
        if (other && !equal(other, stage)) return null
        if (
          additions.some(
            (item) =>
              item.occurredOn === stage.occurredOn &&
              item.name.trim().toLowerCase() === stage.name.trim().toLowerCase()
          )
        )
          continue
      }
      const next = source
        .slice(index + 1)
        .find((e) => e.occurredOn === stage.occurredOn && byId(result, e.id))
      const at = next ? result.findIndex((e) => e.id === next.id) : result.length
      result.splice(at, 0, stage)
    }
  }
  return result.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
}

// Independent field edits can merge; two different edits of the same field need a choice.
export function mergeRecord(
  base: SyncPayload | null,
  local: SyncPayload | null,
  remote: SyncPayload | null
): { value: SyncPayload | null; conflict: boolean } {
  if (equal(local, remote)) return { value: local, conflict: false }
  if (equal(local, base)) return { value: remote, conflict: false }
  if (equal(remote, base)) return { value: local, conflict: false }
  if (local && remote && 'words' in local && 'words' in remote && (!base || 'words' in base))
    return { value: combineEnglish(base, local, remote), conflict: false }
  // A private mobile import may predate the desktop's first submission sync.
  // Accept an extended timeline only when every original event is still intact.
  if (!base && local && remote && 'stages' in local && 'stages' in remote) {
    const { stages: left, ...a } = local
    const { stages: right, ...b } = remote
    if (equal(a, b) && left.length !== right.length) {
      const [short, long] = left.length < right.length ? [left, right] : [right, left]
      let index = 0
      for (const stage of long) if (equal(stage, short[index])) index++
      if (index === short.length) return { value: left.length > right.length ? local : remote, conflict: false }
    }
  }
  if (!base || !local || !remote) return { value: local, conflict: true }
  const a = base as unknown as Record<string, unknown>,
    b = local as unknown as Record<string, unknown>,
    c = remote as unknown as Record<string, unknown>
  const value: Record<string, unknown> = { ...c }
  for (const field of new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(c)])) {
    if (field === 'updatedAt') {
      value[field] = [b[field], c[field]]
        .filter((v) => typeof v === 'string')
        .sort()
        .at(-1)
      continue
    }
    const localChanged = !equal(a[field], b[field]),
      cloudChanged = !equal(a[field], c[field])
    if (
      field === 'stages' &&
      localChanged &&
      cloudChanged &&
      Array.isArray(a.stages) &&
      Array.isArray(b.stages) &&
      Array.isArray(c.stages)
    ) {
      const merged = mergeStages(a.stages, b.stages, c.stages)
      if (!merged) return { value: local, conflict: true }
      value.stages = merged
      continue
    }
    if (localChanged && cloudChanged && !equal(b[field], c[field]))
      return { value: local, conflict: true }
    if (localChanged) value[field] = b[field]
  }
  return { value: value as unknown as SyncPayload, conflict: false }
}

function conflictFor(
  kind: SyncKind,
  id: string,
  local: SyncPayload | null,
  remote: CloudRecord,
  reason?: string
): SyncConflict {
  const content = (local ?? remote.payload) as unknown as Record<string, unknown> | null
  return {
    key: recordKey(kind, id),
    kind,
    id,
    label: String(
      content?.title ??
        content?.name ??
        content?.date ??
        content?.receivedOn ??
        content?.startDate ??
        id
    ),
    local,
    remote,
    reason
  }
}

export class SyncEngine {
  constructor(
    private store: SyncStore,
    private remote: SyncRemote
  ) {}
  pending() {
    return SyncEngine.pending(this.store)
  }
  static pending(store: SyncStore) {
    const local = store.records(),
      base = store.baseline()
    return [...new Set([...Object.keys(local), ...Object.keys(base)])].filter((key) => {
      const kind = key.split(':')[0] as SyncKind
      return store.canWrite(kind) && !equal(local[key] ?? null, base[key]?.payload ?? null)
    }).length
  }
  async run(): Promise<SyncConflict[]> {
    const cloud = Object.fromEntries(
      (await this.remote.list()).map((row) => [recordKey(row.kind, row.record_id), row])
    )
    const initial = this.store.records(),
      previous = this.store.baseline()
    // Idle polling should not rewrite the phone's entire Preferences file for every record.
    const all = [
      ...new Set([...Object.keys(initial), ...Object.keys(previous), ...Object.keys(cloud)])
    ].filter(
      (key) =>
        !equal(previous[key], cloud[key]) ||
        !equal(initial[key] ?? null, cloud[key]?.payload ?? null)
    )
    const priority = (key: string) => {
      if (key.startsWith('project:')) return cloud[key]?.payload === null ? 9 : 0
      // Apply a deleted or finished interval before starting its replacement.
      if (key.startsWith('absence:')) return cloud[key]?.payload === null ? 0 : 1
      if (key.startsWith('checkin:')) {
        const entry = cloud[key]?.payload
        return entry === null
          ? 0
          : entry && 'durationMinutes' in entry && entry.durationMinutes === 0
            ? 3
            : 1
      }
      return key.startsWith('task:') ? 2 : 1
    }
    all.sort((a, b) => priority(a) - priority(b) || a.localeCompare(b))
    const conflicts: SyncConflict[] = []
    for (const key of all) {
      const [kind, id] = key.split(':') as [SyncKind, string]
      for (let attempt = 0; attempt < 3; attempt++) {
        const local = this.store.records()[key] ?? null,
          base = this.store.baseline()[key],
          remote = cloud[key]
        if (this.store.authoritative?.(kind) && local === null) break
        if (equal(local, remote?.payload ?? null)) {
          if (remote && !equal(base, remote)) await this.store.remember(remote)
          break
        }
        if (!this.store.canWrite(kind)) {
          if (remote) await this.store.apply(remote)
          break
        }
        const result = this.store.authoritative?.(kind)
          ? { value: local, conflict: false }
          : mergeRecord(base?.payload ?? null, local, remote?.payload ?? null)
        if (result.conflict && remote) {
          conflicts.push(conflictFor(kind, id, local, remote))
          break
        }
        if (equal(result.value, remote?.payload ?? null) && remote) {
          try {
            await this.store.apply(remote)
          } catch (error) {
            conflicts.push(
              conflictFor(
                kind,
                id,
                local,
                remote,
                error instanceof Error ? error.message : String(error)
              )
            )
          }
          break
        }
        const sent = result.value
        // Two separately valid edits can combine into an invalid time range.
        if (
          remote &&
          sent &&
          !equal(sent, local) &&
          (kind === 'english' ||
            kind === 'task' ||
            kind === 'checkin' ||
            kind === 'absence' ||
            kind === 'stipend' ||
            kind === 'submission')
        ) {
          try {
            parsePayload(kind, id, sent)
          } catch {
            conflicts.push(
              conflictFor(kind, id, local, remote, '合并后的时间或状态不一致，请选择保留的版本。')
            )
            break
          }
        }
        const response = await this.remote.write(kind, id, remote?.revision ?? 0, sent)
        if (!response.record) throw new Error('云端同步记录不存在，请重试。')
        cloud[key] = response.record
        if (response.applied) {
          // A local edit made while the request was in flight remains pending.
          if (!equal(sent, local)) {
            try {
              await this.store.apply(response.record, local)
            } catch (error) {
              conflicts.push(
                conflictFor(
                  kind,
                  id,
                  local,
                  response.record,
                  error instanceof Error ? error.message : String(error)
                )
              )
              break
            }
          } else await this.store.remember(response.record)
          break
        }
        if (attempt === 2)
          conflicts.push(
            conflictFor(
              kind,
              id,
              this.store.records()[key] ?? null,
              response.record,
              '此记录正在其他设备更新，请选择保留的内容。'
            )
          )
      }
    }
    return conflicts
  }
  async resolve(conflict: SyncConflict, choice: 'local' | 'remote') {
    if (choice === 'remote') {
      await this.store.apply(conflict.remote)
      return
    }
    const payload = this.store.records()[conflict.key] ?? null
    const response = await this.remote.write(
      conflict.kind,
      conflict.id,
      conflict.remote.revision,
      payload
    )
    if (!response.applied || !response.record)
      throw new Error('其他设备刚刚更新了这条记录，请刷新后重新选择。')
    await this.store.remember(response.record)
  }
}
