/** Decorative markers only. Custom stage names and workflow state come from the record. */
export function submissionStageColor(name: string) {
  const stage = name.trim().toLowerCase()
  if (/^(accept(ed)?|已?录用|已?接收)$/.test(stage)) return 'var(--green)'
  if (/^(reject(ed)?|拒稿|退稿|已拒稿)$/.test(stage)) return 'var(--red)'
  if (/^(major revision|minor revision|revise|返修|待返修|大修|小修)$/.test(stage)) return 'var(--orange)'
  if (/review|外审|审稿/.test(stage)) return 'var(--indigo)'
  if (/editor|编辑/.test(stage)) return 'var(--teal)'
  return 'var(--blue)'
}
