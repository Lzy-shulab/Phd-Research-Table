import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, Check } from 'lucide-react'
import type { Paper } from '../../../shared/types'
import { usePreviewAnchor } from '../../hooks/use-preview-anchor'
import { PdfCover } from './PdfCover'

// The introduction offers the translation when present. Its saved page
// and the furthest page used for overall progress can be different.
function readingPosition(paper: Paper) {
  const page = Math.max(1, paper.translatedPath ? paper.translatedReadPage : paper.readPage)
  const version = paper.translatedPath ? '中英对照' : '原文'
  const resume = paper.maxReadPage || page > 1 ? `${version} · 第 ${page} 页` : version
  const extra =
    paper.maxReadPage > 0 && paper.maxReadPage !== page
      ? `最远读至第 ${paper.maxReadPage} 页`
      : !paper.translatedPath && paper.pageCount
        ? `共 ${paper.pageCount} 页`
        : ''
  return { resume, extra }
}

export function CatalogCover({ paper, open }: { paper: Paper; open: (trigger: HTMLButtonElement) => void }) {
  const { resume, extra } = readingPosition(paper)
  return (
    <div className="paper-cover-area">
      <button
        className="paper-cover-button"
        onClick={event => open(event.currentTarget)}
        aria-label={`查看文献介绍 ${paper.title}`} aria-haspopup="dialog"
        aria-description={[resume, extra].filter(Boolean).join('，')}
      >
        <PdfCover paper={paper} />
      </button>
      {paper.maxReadPage > 0 && (
        <span className="paper-page-badge">
          <BookOpen size={12} />
          {paper.maxReadPage} / {paper.pageCount || '…'}
        </span>
      )}
    </div>
  )
}

// One intent timer and one preview for the entire shelf, even when the
// keyboard and pointer are on different books.
export function CatalogGrid({ papers, children }: { papers: Paper[]; children: ReactNode }) {
  const { anchor, show, dismiss } = usePreviewAnchor()
  const paperId = anchor?.closest<HTMLElement>('.paper-card')?.dataset.paperId
  const paper = paperId && papers.find((item) => item.id === paperId)
  const trigger = (target: EventTarget | null) =>
    target instanceof Element
      ? target.closest<HTMLButtonElement>('.paper-title, .paper-cover-button')
      : null
  return (
    <div
      className="paper-grid"
      onPointerOver={(event) => {
        if (event.pointerType !== 'mouse' || event.buttons) return
        const button = trigger(event.target)
        if (
          button &&
          button !== trigger(event.relatedTarget) &&
          (!button.classList.contains('paper-title') || button.scrollHeight > button.clientHeight)
        )
          show(button, false)
      }}
      onPointerOut={(event) => {
        const button = trigger(event.target)
        if (button && button !== trigger(event.relatedTarget)) dismiss()
      }}
      onFocus={(event) => {
        const button = trigger(event.target)
        if (button?.matches(':focus-visible')) show(button, true)
      }}
      onBlur={dismiss}
      onKeyDown={dismiss}
    >
      {children}
      {anchor && paper && <CatalogSlip anchor={anchor} paper={paper} />}
    </div>
  )
}

function CatalogSlip({ anchor, paper }: { anchor: HTMLButtonElement; paper: Paper }) {
  const slip = useRef<HTMLDivElement>(null)
  const { resume, extra } = readingPosition(paper)
  useLayoutEffect(() => {
    const card = anchor.closest('.paper-card')!
    const box = card.getBoundingClientRect()
    const button = anchor.getBoundingClientRect()
    const viewport = card.closest('.library-scroll')!.getBoundingClientRect()
    const element = slip.current!
    const edge = Math.max(innerWidth - box.right, box.left) > 334 ? box : button
    const right = innerWidth - edge.right > edge.left
    element.style.maxWidth =
      Math.max(312, (right ? innerWidth - edge.right : edge.left) - 22) + 'px'
    const { offsetWidth: width, offsetHeight: height } = element
    const left = right ? edge.right + 10 : edge.left - width - 10
    const bottom = viewport.bottom - height - 6
    const top = Math.min(
      bottom,
      Math.max(viewport.top + 6, button.top + (button.height - height) / 2)
    )
    element.dataset.side = right ? 'right' : 'left'
    element.style.left = Math.max(12, Math.min(left, innerWidth - width - 12)) + 'px'
    element.style.top = Math.max(48, top) + 'px'
  }, [anchor, paper])

  return createPortal(
    <div
      ref={slip}
      className="catalog-slip"
      data-reading-status={paper.readingStatus}
      aria-hidden="true"
    >
      <div className="catalog-imprint">
        <span>
          {[paper.journal, paper.year].filter(Boolean).join(' · ') || paper.originalName || 'PDF'}
        </span>
        <i>{paper.readingStatus === 'done' ? <Check size={16} /> : <BookOpen size={16} />}</i>
      </div>
      <strong>{paper.title}</strong>
      {paper.authors && <p>{paper.authors}</p>}
      <div className="catalog-position">
        <span>{resume}</span>
        {extra && <span>{extra}</span>}
      </div>
    </div>,
    document.body
  )
}
