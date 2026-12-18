import { useLayoutEffect, useRef, useState } from 'react'
import { FileText, Image as ImageIcon } from 'lucide-react'
import type { Paper } from '../../../shared/types'
import type { IllustratedEdition } from '../../lib/publication-editions'
import { PdfCover } from '../literature/PdfCover'

export function IllustratedCover({
  paper,
  edition
}: {
  paper: Paper
  edition: IllustratedEdition
}) {
  const year = paper.publishedDate.slice(0, 4) || paper.year
  const venue =
    edition.id === 'grotto' && /international archives of the photogrammetry/i.test(paper.journal)
      ? 'ISPRS Archives'
      : paper.journal
  return (
    <span className="edition-sheet" data-edition={edition.id} aria-hidden="true">
      <img src={edition.image} alt="" draggable={false} decoding="sync" />
      <span className="edition-byline">
        <span>{venue}</span>
        <time>{year}</time>
      </span>
      <span className="edition-lettering">
        <span className="edition-name">{edition.headline}</span>
        <span className="edition-subject">{edition.subject}</span>
        {paper.authors && <span className="edition-authors">{paper.authors}</span>}
      </span>
    </span>
  )
}

export function EditionPreview({
  paper,
  edition,
  initialPage,
  source
}: {
  paper: Paper
  edition: IllustratedEdition
  initialPage: boolean
  source?: { x: number; y: number; width: number; height: number }
}) {
  const [page, setPage] = useState(initialPage && !!paper.sourcePath)
  const proof = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const face = proof.current
    if (!face || !source) return
    const target = face.getBoundingClientRect()
    if (!target.width || !target.height) return
    face.style.setProperty('--from-x', `${source.x - target.x - target.width / 2}px`)
    face.style.setProperty('--from-y', `${source.y - target.y - target.height / 2}px`)
    face.style.setProperty('--from-w', String(source.width / target.width))
    face.style.setProperty('--from-h', String(source.height / target.height))
    face.dataset.placed = 'true'
  }, [source])
  return (
    <div className="book-detail-preview edition-preview">
      <div className="edition-window">
        <div
          ref={proof}
          className="edition-proof"
          data-page={page}
          role="img"
          aria-label={edition.description}
        >
          <IllustratedCover paper={paper} edition={edition} />
        </div>
        {page && (
          <div className="edition-page">
            <PdfCover paper={paper} />
          </div>
        )}
      </div>
      {paper.sourcePath && (
        <button type="button" className="edition-swap" onClick={() => setPage(!page)}>
          {page ? (
            <>
              <ImageIcon size={15} />
              查看插画封面
            </>
          ) : (
            <>
              <FileText size={15} />
              查看 PDF 首页
            </>
          )}
        </button>
      )}
    </div>
  )
}
