import { useCallback, useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CompactCompanion } from '../../../interface/CompactCompanion'
import { BookOpen, BookOpenText, Languages, Pencil, RefreshCw, X } from 'lucide-react'
import type { Paper, PaperVariant } from '../../../shared/types'
import type { PaperOverview } from '../../../shared/overview'
import { useLibrary } from '../../stores/library'
import { requestMetadata, useMetadataJobs } from '../../lib/metadata'
import { readIntroduction } from '../../lib/read-abstract'
import { JournalRanks } from './JournalRanks'
import { FolioFace, TranslationButton } from './LiteratureCarousel'
import { Button } from '../ui/button'

export interface IntroductionOrigin {
  id: string
  trigger: HTMLElement
  card: HTMLElement
  binding: string
  previewUrl?: string
}

function Abstract({ paper, overviewOpen }: { paper: Paper; overviewOpen: boolean }) {
  const [translated, setTranslated] = useState(true)
  const [overview, setOverview] = useState<PaperOverview | null>(null)
  const [source, setSource] = useState<string | undefined>(paper.abstract.trim() || undefined)
  const [excerpt, setExcerpt] = useState('')
  useEffect(() => {
    if (overviewOpen) return
    const controller = new AbortController()
    const signal = controller.signal
    void (async () => {
      const cached = await window.workbench.paperOverview(paper.id).catch(() => null)
      if (signal.aborted) return
      const value = cached?.ok ? cached.data : null
      setOverview(value)
      const text = value?.sourceAbstract || paper.abstract.trim()
      if (text || !paper.sourcePath) {
        setSource(text)
        setExcerpt('')
        return
      }
      const local = await readIntroduction(paper.id, signal).catch(() => null)
      if (!signal.aborted) {
        setSource(local?.abstract ?? '')
        setExcerpt(local?.excerpt ?? '')
      }
    })()
    return () => controller.abort()
  }, [paper.id, paper.abstract, paper.sourcePath, overviewOpen])
  const chinese = translated && overview
  return (
    <>
      <div className="intro-section-heading">
        <h3>{chinese ? '中文摘要' : excerpt ? '正文节选' : '原文摘要'}</h3>
        {overview && (
          <button type="button" onClick={() => setTranslated(!translated)}>
            <Languages size={15} />
            {chinese ? '查看原文' : '查看中文'}
          </button>
        )}
      </div>
      {chinese && <p className="intro-translated-title">{chinese.titleZh}</p>}
      {source === undefined ? (
        <p className="intro-feedback" role="status">
          <span className="tiny-spinner" />
          正在提取首页摘要…
        </p>
      ) : source || excerpt ? (
        <p className="intro-abstract" lang={chinese ? 'zh-CN' : undefined}>
          {chinese ? chinese.abstractZh : source || excerpt}
        </p>
      ) : (
        <p className="intro-feedback">
          未找到可提取的摘要。可在「中英摘要」中粘贴原文，或直接阅读 PDF。
        </p>
      )}
      {paper.notes && (
        <>
          <h3>我的笔记</h3>
          <p className="intro-notes">{paper.notes}</p>
        </>
      )}
    </>
  )
}

export function PaperIntroduction({
  paper,
  origin,
  onClose,
  onEdit,
  onOverview,
  onTranslate,
  overviewOpen
}: {
  paper: Paper
  origin: IntroductionOrigin
  overviewOpen: boolean
  onClose: () => void
  onEdit: (id: string) => void
  onOverview: (id: string) => void
  onTranslate: (paper: Paper) => void
}) {
  const [open, setOpen] = useState(true)
  const primary = useRef<HTMLButtonElement>(null)
  const identifying = useMetadataJobs((state) => !!state.ids[paper.id])
  const preferred = paper.translatedPath ? 'translated' : 'source'
  const resume = preferred === 'translated' ? paper.translatedReadPage : paper.readPage
  const read = (variant: PaperVariant) => useLibrary.getState().openPaper(paper.id, variant)
  const status =
    paper.readingStatus === 'done'
      ? '已读完'
      : paper.readingStatus === 'reading'
        ? '阅读中'
        : '未读'
  const introduction = [
    status,
    paper.pageCount && `共 ${paper.pageCount} 页`,
    resume > 1 && `上次读到第 ${resume} 页`,
    paper.highlights.length > 0 && `${paper.highlights.length} 处批注`
  ]
    .filter(Boolean)
    .join(' · ')

  // Both ends of the transition are real layout boxes. The PDF page itself
  // stays opaque while the sleeve and surrounding information move.
  const place = useCallback(
    (face: HTMLButtonElement | null) => {
      if (!face || !origin.card.isConnected) return
      const rect = origin.card.getBoundingClientRect()
      const target = face.parentElement!.getBoundingClientRect()
      if (!rect.width || !target.width) return
      face.style.setProperty(
        '--from-x',
        `${rect.x + rect.width / 2 - target.x - target.width / 2}px`
      )
      face.style.setProperty(
        '--from-y',
        `${rect.y + rect.height / 2 - target.y - target.height / 2}px`
      )
      face.style.setProperty('--from-w', String(rect.width / target.width))
      face.style.setProperty('--from-h', String(rect.height / target.height))
      face.dataset.placed = 'true'
    },
    [origin]
  )

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="intro-overlay" />
        <Dialog.Content
          className="literature-intro"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            primary.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (origin.trigger.isConnected) origin.trigger.focus({ preventScroll: true })
            onClose()
          }}
        >
          <div className="intro-illustration">
            <div className="intro-card-frame">
              <button
                type="button"
                className="intro-paper"
                aria-label={preferred === 'translated' ? '阅读中英对照' : '打开原文 PDF'}
                data-binding={origin.binding}
                ref={place}
                onClick={() => read(preferred)}
              >
                <FolioFace paper={paper} initialUrl={origin.previewUrl} />
              </button>
            </div>
            <p className="intro-position">{introduction}</p>
          </div>
          <div className="intro-content">
            <div className="intro-scroll" tabIndex={0} aria-label="文献介绍">
              <div className="intro-venue">
                {[paper.journal, paper.publishedDate || paper.year].filter(Boolean).join(' · ')}
                <JournalRanks journal={paper.journal} />
              </div>
              <Dialog.Title className="intro-title">{paper.title}</Dialog.Title>
              {paper.authors && <p className="intro-authors">{paper.authors}</p>}
              {(paper.doi || paper.arxivId) && (
                <p className="intro-reference">
                  {paper.arxivId && <span>arXiv:{paper.arxivId}</span>}
                  {paper.doi && <span>DOI {paper.doi}</span>}
                </p>
              )}
              {!!paper.tags.length && (
                <div className="intro-tags">
                  {paper.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              )}
              <Abstract paper={paper} overviewOpen={overviewOpen} />
              {paper.collection === 'library' && (
                <div className="intro-metadata">
                  <button
                    type="button"
                    onClick={() => void requestMetadata(paper)}
                    disabled={identifying}
                  >
                    <RefreshCw size={14} />
                    {identifying
                      ? '识别中…'
                      : paper.metadataCheckedAt
                        ? '重新识别文献信息'
                        : '自动识别文献信息'}
                  </button>
                  {paper.metadataStatus !== 'ready' && paper.metadataMessage && (
                    <span>{paper.metadataMessage}</span>
                  )}
                </div>
              )}
            </div>
            <div className="intro-actions">
              <button
                ref={primary}
                type="button"
                className="button button-primary intro-read"
                onClick={() => read(preferred)}
              >
                <BookOpen size={17} />
                {resume > 1 ? '继续阅读' : preferred === 'translated' ? '阅读译文' : '阅读原文'}
              </button>
              {paper.translatedPath ? (
                <Button onClick={() => read('source')}>原文</Button>
              ) : (
                <TranslationButton paper={paper} translate={onTranslate} />
              )}
              <button className="folio-control" type="button" onClick={() => onOverview(paper.id)}>
                <BookOpenText size={16} />
                中英摘要
              </button>
              <button
                className="folio-control"
                type="button"
                aria-label="编辑文献"
                title="编辑文献"
                onClick={() => onEdit(paper.id)}
              >
                <Pencil size={15} />
              </button>
              <CompactCompanion />
            </div>
          </div>
          <Dialog.Close asChild>
            <button className="intro-close" type="button" aria-label="关闭文献介绍">
              <X size={18} />
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
