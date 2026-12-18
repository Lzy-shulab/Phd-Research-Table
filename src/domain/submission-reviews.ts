import type { RevisionItem, Submission } from '../shared/types'

export function groupReviews<T extends Pick<RevisionItem, 'reviewer'>>(items: T[]) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const reviewer = item.reviewer.trim()
    const group = groups.get(reviewer) ?? []
    group.push(item)
    groups.set(reviewer, group)
  }
  return [...groups].map(([reviewer, items]) => ({ reviewer, items }))
}

const heading =
  /^(?:#{1,5}\s*)?((?:(?:associate |handling )?editor(?:['’]s)?(?: comments?)?|编辑(?:意见)?|(?:reviewer|referee|审稿人|审稿专家)\s*(?:#|No\.?)?\s*(?:\d+|[一二三四五六七八九十]+|[A-Z])))(?:\s*[:：]\s*(.*)|\s*)$/i
const marker =
  /^(?:[-*•▪]\s+|(?:\d{1,3}[、.．)]|[(（]\d{1,3}[)）])\s*(?!\d)|(?:comment|point|意见|问题)\s*#?\d{1,3}\s*[:：.、)]\s*)/i

// Keep line-wrapped comments together. Unnumbered pasted text is split at
// paragraph breaks. The author can inspect and amend the result before saving.
export function splitReviews(text: string) {
  const items: Pick<RevisionItem, 'reviewer' | 'content'>[] = []
  let reviewer = ''
  let lines: string[] = []
  const commit = () => {
    const content = lines.join('\n').trim()
    if (content) items.push({ reviewer, content })
    lines = []
  }
  for (let line of text.split(/\r\n?|\n/)) {
    line = line.trim()
    if (!line) {
      commit()
      continue
    }
    const header = heading.exec(line)
    if (header) {
      commit()
      reviewer = header[1]!
      line = header[2] ?? ''
    }
    if (marker.test(line)) {
      commit()
      line = line.replace(marker, '')
    }
    if (line) lines.push(line)
  }
  commit()
  return items
}

export function responseLetter(
  item: Pick<Submission, 'title' | 'journal' | 'manuscriptId' | 'reviewItems'>
) {
  const parts = [
    '# Response to reviewers',
    '**Manuscript**  ' + item.title,
    '**Journal**  ' + item.journal
  ]
  if (item.manuscriptId) parts.push('**Manuscript ID**  ' + item.manuscriptId)
  for (const group of groupReviews(item.reviewItems)) {
    parts.push('## ' + (group.reviewer || 'Comments'))
    group.items.forEach((review, index) => {
      parts.push(
        '### Comment ' + (index + 1),
        review.content,
        '**Response**',
        review.response?.trim() || '[Response pending]'
      )
    })
  }
  return parts.join('\n\n') + '\n'
}
