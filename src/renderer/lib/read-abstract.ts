import { extractPaperAbstract } from '../../domain/overview'
import { closePdf, openPdf } from './pdf'

// Read only the labelled abstract. Opening an introduction never starts a
// translation, changes the reading position or sends a PDF off this machine.
export async function readAbstract(id: string) {
  return (await readIntroduction(id)).abstract
}

// A missing abstract is common in scanned and conference papers. A labelled
// excerpt is useful for browsing, but never feed it into abstract translation.
export async function readIntroduction(id: string, signal?: AbortSignal) {
  const pdf = await openPdf(id, 'source')
  try {
    let text = ''
    for (let number = 1; number <= Math.min(pdf.numPages, 3); number++) {
      if (signal?.aborted) break
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      text +=
        '\n' +
        content.items
          .filter((item) => 'str' in item)
          .map((item) => item.str + (item.hasEOL ? '\n' : ' '))
          .join('')
      const abstract = extractPaperAbstract(text)
      if (abstract) return { abstract, excerpt: '' }
    }
    const section = /(?:^|\n)\s*(?:(?:1|I)[.、]?\s*)?(?:Introduction|引言|绪论)\s*\n/i.exec(text)
    const start = section ? section.index + section[0].length : 0
    const excerpt =
      text
        .slice(start)
        .split(/\n\s*\n/)
        .map((item) =>
          item
            .replace(/([a-z])-\s*\n\s*([a-z])/g, '$1$2')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .find((item) => item.length >= 80) ?? ''
    return { abstract: '', excerpt: excerpt.length > 630 ? excerpt.slice(0, 630) + '…' : excerpt }
  } finally {
    await closePdf(pdf)
  }
}
