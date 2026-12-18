import { Preferences } from '@capacitor/preferences'
import { z } from 'zod'
import { syncedSubmissionSchema } from '../domain/submissions'
import { mergeSubmissionHistory, type HistoryStage, type IdentifiedStage } from '../domain/submission-history'
import { stipendListSchema } from '../domain/reports'
import { openPrivateData } from './privateData'
import type { SyncStore } from '../sync/engine'
import { equal, mergeRecord } from '../sync/engine'
import {
  recordKey,
  type CloudRecord,
  type SyncKind,
  type SyncPayload,
  type SyncPayloads
} from '../shared/cloud-sync'
import { parsePayload, validateCheckinCollection, validateAbsences } from '../sync/validation'

interface MobileData {
  records: Record<string, SyncPayload>
  baseline: Record<string, CloudRecord>
  lastSyncedAt?: string
  researchImported?: boolean
  journalLinks?: Record<string, IdentifiedStage[]>
}
export class MobileStore implements SyncStore {
  private state: MobileData = { records: {}, baseline: {} }
  private queued: Promise<void> = Promise.resolve()
  private updating = false
  private dirty = false
  constructor(
    private userId: string,
    private changed: () => void
  ) {}
  async load() {
    const { value } = await Preferences.get({ key: `research-mobile-data-${this.userId}` })
    if (value) {
      const saved = JSON.parse(value) as MobileData
      if (!saved.records || !saved.baseline) throw new Error('本机记录无法读取。')
      this.state = saved
    }
    this.changed()
  }
  records() {
    return this.state.records
  }
  baseline() {
    return this.state.baseline
  }
  canWrite(kind: SyncKind) {
    return kind !== 'gpu' && kind !== 'codex'
  }
  lastSyncedAt() {
    return this.state.lastSyncedAt ?? null
  }
  // Run only inside a requested update, after the authenticated list succeeds.
  // Cloud rows (including tombstones) and prior local edits always take priority.
  async importMissingResearch(
    cloud: CloudRecord[],
    bundle: string = import.meta.env.VITE_PRIVATE_RESEARCH ?? ''
  ) {
    if (!bundle || this.state.researchImported) return 0
    const input = await openPrivateData(this.userId, bundle)
    if (!input) return 0
    const { stipends, submissions } = z
      .object({
        stipends: stipendListSchema,
        submissions: z.array(syncedSubmissionSchema)
      })
      .strict()
      .parse(input)
    const existing = new Set(cloud.map((row) => recordKey(row.kind, row.record_id)))
    const records = { ...this.state.records }
    let added = 0
    const add = (
      kind: 'stipend' | 'submission',
      item: SyncPayloads['stipend'] | SyncPayloads['submission']
    ) => {
      const key = recordKey(kind, item.id)
      if (existing.has(key) || this.state.baseline[key] || records[key]) return
      records[key] = item
      added++
    }
    for (const grant of stipends) add('stipend', grant)
    for (const paper of submissions) add('submission', paper)
    this.state = { ...this.state, records, researchImported: true }
    await this.persist()
    return added
  }
  async update<T>(run: () => Promise<T>): Promise<T> {
    this.updating = true
    try {
      const result = await run()
      this.state.lastSyncedAt = new Date().toISOString()
      this.dirty = true
      return result
    } finally {
      this.updating = false
      if (this.dirty) await this.persist()
    }
  }
  private persist() {
    if (this.updating) {
      this.dirty = true
      return Promise.resolve()
    }
    this.dirty = false
    const value = JSON.stringify(this.state)
    const next = this.queued
      .catch(() => {})
      .then(() => Preferences.set({ key: `research-mobile-data-${this.userId}`, value }))
    this.queued = next
    this.changed()
    return next
  }
  async remember(record: CloudRecord) {
    this.state.baseline = {
      ...this.state.baseline,
      [recordKey(record.kind, record.record_id)]: record
    }
    await this.persist()
  }
  // Keep the publisher's original labels locally so a subsequent refresh
  // recognizes events the user has since corrected on either device.
  async appendJournal(paper: SyncPayloads['submission'], events: HistoryStage[]) {
    const current = this.records()[recordKey('submission', paper.id)] as SyncPayloads['submission'] | undefined
    if (!current || current.manuscriptId !== paper.manuscriptId ||
        current.journal !== paper.journal || current.title !== paper.title)
      throw new Error('稿件资料已变化，请重新打开投稿再查询。')
    const result = mergeSubmissionHistory(current.stages, events, this.state.journalLinks?.[paper.id])
    if (result.added) this.put('submission', paper.id, { ...current, stages: result.stages })
    this.state.journalLinks = { ...this.state.journalLinks, [paper.id]: result.links }
    await this.persist()
    return result.added
  }
  private put(kind: SyncKind, id: string, payload: SyncPayload | null) {
    const parsed = payload === null ? null : parsePayload(kind, id, payload)
    const records = { ...this.state.records }
    if (parsed) records[recordKey(kind, id)] = parsed
    else delete records[recordKey(kind, id)]
    if (kind === 'checkin')
      validateCheckinCollection(
        Object.entries(records)
          .filter(([key]) => key.startsWith('checkin:'))
          .map(([, value]) => value as SyncPayloads['checkin'])
      )
    if (kind === 'absence')
      validateAbsences(
        Object.entries(records)
          .filter(([key]) => key.startsWith('absence:'))
          .map(([, value]) => value)
      )
    this.state.records = records
  }
  async edit(
    kind: SyncKind,
    id: string,
    payload: SyncPayload | null,
    original?: SyncPayload | null
  ) {
    if (!this.canWrite(kind)) throw new Error('此内容由电脑端更新。')
    // A manual update can finish while an editor is open.
    if (original !== undefined) {
      const current = this.records()[recordKey(kind, id)] ?? null
      const merged = mergeRecord(original, payload, current)
      if (merged.conflict) throw new Error('电脑刚刚修改了这条记录，请返回查看最新内容后再编辑。')
      payload = merged.value
    }
    this.put(kind, id, payload)
    await this.persist()
  }
  async apply(record: CloudRecord, expectedLocal?: SyncPayload | null) {
    let payload = record.payload
    if (expectedLocal !== undefined) {
      const current = this.records()[recordKey(record.kind, record.record_id)] ?? null
      if (!equal(current, expectedLocal)) {
        const merged = mergeRecord(expectedLocal, current, payload)
        if (merged.conflict) throw new Error('同步期间这条记录又有修改，请选择保留的内容。')
        payload = merged.value
      }
    }
    this.put(record.kind, record.record_id, payload)
    this.state.baseline = {
      ...this.state.baseline,
      [recordKey(record.kind, record.record_id)]: record
    }
    await this.persist()
  }
}
