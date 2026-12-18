import { memo, useLayoutEffect, type RefObject } from 'react'
import { motion, useTransform, type MotionValue } from 'motion/react'
import {
  ArrowUpRight,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Languages,
  Pencil,
  Check,
  FileText
} from 'lucide-react'
import type { Paper } from '../../../shared/types'
import { useLibrary } from '../../stores/library'
import { useCardTrack } from '../../hooks/use-card-track'
import {
  bindingFor,
  initialPaperIndex,
  shelfPose,
  shelfWindow
} from '../../lib/literature-carousel'
import { PdfCover } from './PdfCover'

export type Introduce = (paper: Paper, trigger: HTMLElement, card?: HTMLElement) => void

export function TranslationButton({
  paper,
  translate
}: {
  paper: Paper
  translate: (paper: Paper) => void
}) {
  const active = useLibrary((state) =>
    state.activeTranslationProgress.find((job) => job.paperId === paper.id)
  )
  const busy = ['queued', 'translating'].includes(paper.translationStatus)
  const failed = ['failed', 'interrupted'].includes(paper.translationStatus)
  const label = paper.translatedPath
    ? '阅读译文'
    : paper.translationStatus === 'queued'
      ? '等待翻译'
      : busy
        ? active?.percent != null
          ? `翻译 ${Math.round(active.percent)}%`
          : '翻译中'
        : failed
          ? '重试翻译'
          : '全文翻译'
  return (
    <button
      type="button"
      className="folio-control folio-translate"
      disabled={busy && !paper.translatedPath}
      title={
        failed
          ? paper.translationError
          : paper.translatedPath
            ? '打开中英对照译文'
            : '生成中英对照 PDF'
      }
      onClick={() =>
        paper.translatedPath
          ? useLibrary.getState().openPaper(paper.id, 'translated')
          : translate(paper)
      }
    >
      {busy && !paper.translatedPath ? <span className="tiny-spinner" /> : <Languages size={16} />}
      {label}
    </button>
  )
}

// The same sleeve travels into the introduction. On arrival the jacket slips
// down to reveal the uncropped page, with the full citation alongside it.
export const FolioFace = memo(function FolioFace({
  paper,
  folder,
  initialUrl
}: {
  paper: Paper
  folder?: string
  initialUrl?: string
}) {
  const progress =
    paper.readingStatus === 'done' ? 100 : Math.max(0, Math.min(99, Math.round(paper.readProgress)))
  const state =
    paper.readingStatus === 'done'
      ? '已读完'
      : paper.readingStatus === 'reading'
        ? '阅读中'
        : '未读'
  const venue = paper.journal || (paper.arxivId ? 'arXiv' : folder || '未分类')
  const year = paper.year || paper.publishedDate.slice(0, 4)
  const page = paper.translatedPath ? paper.translatedReadPage : paper.readPage
  const resume = paper.readingStatus === 'reading' && page > 1
  const pageLabel = resume ? `第 ${page} 页` : paper.pageCount ? `${paper.pageCount} 页` : ''
  return (
    <span className="folio-face" aria-hidden="true">
      <span className="folio-edition">
        <span>{venue}</span>
        {year && <time>{year}</time>}
      </span>
      <span className="folio-leaf">
        <PdfCover paper={paper} initialUrl={initialUrl} />
      </span>
      <span className="folio-jacket">
        <span className="folio-title">{paper.title}</span>
        <span className="folio-author">{paper.authors || '作者信息待补充'}</span>
        <span className="folio-context">
          {pageLabel && <span>{pageLabel}</span>}
          {paper.translatedPath && (
            <span>
              <Languages size={14} />
              中英对照
            </span>
          )}
          {!paper.translatedPath && paper.translationStatus === 'translating' && (
            <span>翻译中</span>
          )}
          {paper.highlights.length > 0 && <span>{paper.highlights.length} 处批注</span>}
        </span>
        <span className="folio-bookmark">
          <span>
            {paper.readingStatus === 'done' && <Check size={14} />}
            {state}
          </span>
          <span className="folio-rule">
            <i style={{ transform: `scaleX(${progress / 100})` }} />
          </span>
          <span>{progress}%</span>
        </span>
      </span>
    </span>
  )
})

function ShelfCard({
  paper,
  folder,
  binding,
  index,
  current,
  position,
  select,
  introduce
}: {
  paper: Paper
  folder?: string
  binding: string
  index: number
  current: number
  position: MotionValue<number>
  select: (index: number) => void
  introduce: Introduce
}) {
  const pose = useTransform(() => shelfPose(index - position.get()))
  const transform = useTransform(pose, (p) => p.transform)
  const opacity = useTransform(pose, (p) => p.opacity)
  const zIndex = useTransform(pose, (p) => p.z)
  const selected = current === index
  const buffered = Math.abs(index - current) > 2
  return (
    <motion.div
      className="folio-slot"
      data-binding={binding}
      data-paper-id={paper.id}
      data-offset={index - current}
      style={{ transform, opacity, zIndex }}
      aria-hidden={buffered || undefined}
      inert={buffered}
    >
      <button
        type="button"
        className="folio-card"
        aria-current={selected || undefined}
        aria-haspopup={selected ? 'dialog' : undefined}
        tabIndex={selected ? 0 : -1}
        aria-label={(selected ? '查看文献介绍 ' : '选中文献 ') + paper.title}
        aria-description={
          selected
            ? [
                paper.authors,
                paper.journal,
                paper.year,
                paper.readingStatus === 'done' ? '已读完' : `阅读进度 ${paper.readProgress}%`
              ]
                .filter(Boolean)
                .join('，')
            : undefined
        }
        title={paper.title}
        onClick={(e) => (selected ? introduce(paper, e.currentTarget) : select(index))}
      >
        <FolioFace paper={paper} folder={folder} />
      </button>
    </motion.div>
  )
}

type Props = {
  papers: Paper[]
  bindings: Map<string, number>
  folders: Map<string, { name: string }>
  focused: RefObject<string | undefined>
  introduce: Introduce
  edit: (id: string) => void
  overview: (id: string) => void
  translate: (paper: Paper) => void
}

export function LiteratureCarousel({
  papers,
  bindings,
  folders,
  focused,
  introduce,
  edit,
  overview,
  translate
}: Props) {
  const count = papers.length
  const initial = initialPaperIndex(papers, focused.current)
  const { current, stage, position, select, shift, scrub, handlers, navigate } = useCardTrack(
    count,
    initial
  )
  const paper = papers[current]!
  useLayoutEffect(() => {
    focused.current = paper.id
  }, [focused, paper.id])
  return (
    <section
      className="folio-carousel"
      aria-label="文献卡片"
      aria-roledescription="轮播"
      data-testid="paper-card"
      data-count={count}
      onKeyDown={navigate}
    >
      <div className="folio-stage" ref={stage} {...handlers}>
        {shelfWindow(current, count).map((index) => {
          const item = papers[index]!
          return (
            <ShelfCard
              key={item.id}
              paper={item}
              folder={item.folderId ? folders.get(item.folderId)?.name : undefined}
              index={index}
              current={current}
              position={position}
              binding={bindingFor(bindings.get(item.id) ?? index)}
              select={select}
              introduce={introduce}
            />
          )
        })}
      </div>
      <div className="folio-actions" role="group" aria-label="当前文献操作">
        <button
          className="folio-control folio-introduce"
          type="button"
          aria-haspopup="dialog"
          onClick={(e) =>
            introduce(
              paper,
              e.currentTarget,
              stage.current?.querySelector<HTMLElement>('[aria-current=true]') ?? undefined
            )
          }
        >
          <FileText size={16} />
          查看介绍
          <ArrowUpRight size={14} />
        </button>
        <TranslationButton paper={paper} translate={translate} />
        <button type="button" className="folio-control" onClick={() => overview(paper.id)}>
          <BookOpenText size={16} />
          中英摘要
        </button>
        <button
          type="button"
          className="folio-control"
          title="编辑文献"
          onClick={() => edit(paper.id)}
        >
          <Pencil size={15} />
          编辑
        </button>
      </div>
      <div className="folio-navigation" role="group" aria-label="选择文献">
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="上一篇文献"
              onClick={() => shift(-1)}
              disabled={!current}
            >
              <ChevronLeft size={19} />
            </button>
            <div className="folio-index">
              {count <= 9 ? (
                papers.map((item, i) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => select(i)}
                    title={item.title}
                    aria-pressed={i === current}
                    aria-label={`第 ${i + 1} 篇，${item.title}`}
                    tabIndex={-1}
                  />
                ))
              ) : (
                <input
                  type="range"
                  min={1}
                  max={count}
                  step={1}
                  value={current + 1}
                  aria-label="按序号选择文献"
                  aria-valuetext={`第 ${current + 1} 篇，${paper.title}`}
                  onChange={(e) => scrub(e.currentTarget.valueAsNumber - 1)}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              )}
            </div>
            <span className="folio-position" aria-live="polite" aria-atomic="true">
              {current + 1} / {count}
              <span className="folio-sr">，{paper.title}</span>
            </span>
            <button
              type="button"
              aria-label="下一篇文献"
              onClick={() => shift(1)}
              disabled={current === count - 1}
            >
              <ChevronRight size={19} />
            </button>
          </>
        )}
      </div>
    </section>
  )
}
