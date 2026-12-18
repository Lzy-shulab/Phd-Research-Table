import {
  recordKey,
  type CloudRecord,
  type SyncPayload,
  type SyncStatus
} from '../shared/cloud-sync'
import { equal, type SyncRemote, type SyncStore } from './engine'
import { parsePayload } from './validation'

type ResearchStore = Pick<SyncStore, 'baseline' | 'remember'> & {
  researchRecords(): Record<string, SyncPayload>
}

export function researchCounts(store: ResearchStore): NonNullable<SyncStatus['research']> {
  const map = store.baseline()
  const counts = { stipends: 0, submissions: 0 }
  for (const [key, item] of Object.entries(store.researchRecords())) {
    if (!equal(map[key]?.payload, item)) continue
    if (key.startsWith('stipend:')) counts.stipends++
    if (key.startsWith('submission:')) counts.submissions++
  }
  return counts
}

// Initial upload for existing desktops. This operation only inserts missing
// research rows. Changed versions and deletions belong to normal two-way sync.
export async function backfillResearch(store: ResearchStore, remote: SyncRemote) {
  const local = store.researchRecords()
  const baseline = store.baseline()
  const byKey = (rows: CloudRecord[]) =>
    new Map(rows.map((row) => [recordKey(row.kind, row.record_id), row]))
  const cloud = byKey(await remote.list())
  const summary = { stipends: 0, submissions: 0, stages: 0, inserted: 0, skipped: 0 }
  for (const [key, item] of Object.entries(local)) {
    if (baseline[key] || cloud.has(key)) continue
    const [kind, id] = key.split(':')
    if ((kind !== 'stipend' && kind !== 'submission') || !id) continue
    const payload = parsePayload(kind, id, item)
    const sent = await remote.write(kind, id, 0, payload)
    if (sent.applied && sent.record && equal(sent.record.payload, item)) {
      await store.remember(sent.record)
      summary.inserted++
    }
  }
  const verified = byKey(await remote.list())
  for (const [key, item] of Object.entries(local)) {
    const record = verified.get(key)
    if (!record || !equal(record.payload, item)) {
      summary.skipped++
      continue
    }
    if (!baseline[key] && cloud.has(key)) await store.remember(record)
    if (record.kind === 'stipend') summary.stipends++
    if (record.kind === 'submission' && 'stages' in item) {
      summary.submissions++
      summary.stages += item.stages.length
    }
  }
  return summary
}
