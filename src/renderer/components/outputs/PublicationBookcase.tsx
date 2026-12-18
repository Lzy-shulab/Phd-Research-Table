import { useEffect, useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CompactCompanion } from '../../../interface/CompactCompanion'
import { AnimatePresence, motion } from 'motion/react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { ArrowRight, Award, BookOpen, CalendarDays, Languages, Pencil, Users, X } from 'lucide-react'
import type { Paper } from '../../../shared/types'
import { useLibrary } from '../../stores/library'
import { PdfCover } from '../literature/PdfCover'
import { Button } from '../ui/button'
import { PublicationFan } from './PublicationFan'
import { editionFor, editionImages, editionsReady, prepareEditions } from '../../lib/publication-editions'
import { EditionPreview } from './IllustratedCover'
import { publicationHonorDetails } from './publication-honors'
import { arrivalEase, departureEase } from '../../lib/motion'

export function PublicationBookcase({ papers, order, layout, edit, translate }: {
  papers: Paper[]
  order: Map<string, number>
  layout: 'fan' | 'grid'
  edit: (id: string) => void
  translate: (paper: Paper) => void
}) {
  const prints = useMemo(() => editionImages(papers), [papers])
  const [prepared, setPrepared] = useState(() => editionsReady(prints))
  useEffect(() => {
    let active = true
    if (!editionsReady(prints) || !prepared) {
      void prepareEditions(prints).then(() => { if (active) setPrepared(true) })
    }
    return () => { active = false }
  }, [prepared, prints])
  const featured = useRef<string | null>(null)
  const presented = useRef(false)
  const [showPages, setShowPages] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const handingOff = useRef(false)
  const [selection, setSelection] = useState<{ id: string; x: number; y: number; width: number; height: number } | null>(null)
  const [open, setOpen] = useState(false)
  const reduced = useReducedMotion()
  const paper = papers.find((item) => item.id === selection?.id)
  const edition = paper && editionFor(paper)
  const sharedArtwork = !!edition && (!showPages || !paper?.sourcePath) && !reduced
  const closeFor = (action: () => void) => { handingOff.current = true; setOpen(false); action() }
  const showDetails = (item: Paper, button: HTMLButtonElement) => {
    const cover = layout === 'fan'
      ? button.closest('.publication-fan')?.querySelector('.fan-card[aria-current=true] .edition-sheet')
      : button.querySelector('.edition-thumbnail')
    const bounds = (cover ?? button).getBoundingClientRect()
    trigger.current = button
    handingOff.current = false
    featured.current = item.id
    setSelection({ id: item.id, x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, width: bounds.width, height: bounds.height })
    setOpen(true)
  }
  // Expand from the actual pressed face, including a tilted side or the grid.
  // The metadata follows the cover once the page has room to be read.
  const offset = selection ? selection.x - innerWidth / 2 : 0
  const pose = reduced ? { opacity: 0 } : {
    opacity: 0, scale: selection ? Math.max(.42, Math.min(.74, selection.height / Math.min(innerHeight - 80, 710))) : .7,
    x: offset * .89, y: selection ? (selection.y - innerHeight / 2) * .88 : 12,
    rotateY: Math.max(-13, Math.min(13, offset * -.04)) || -6, rotateX: 5
  }
  if (!prepared) return <div className="publication-fan" aria-busy="true" aria-label="正在准备成果封面"><div className="fan-frame" /></div>
  return <div className="publication-bookcase" aria-label="科研成果卡片" data-artwork={sharedArtwork || undefined}>
    {layout === 'fan'
      ? <PublicationFan key={papers.map(p => p.id).join('|')} papers={papers} order={order}
          presented={presented} showPages={showPages} togglePages={() => setShowPages(value => !value)}
          selected={featured} open={showDetails} expanded={open ? paper?.id : undefined}/>
      : <div className="book-shelf-books">{papers.map(item => {
        const art = editionFor(item)
        const honor = publicationHonorDetails.find(detail => item.honors.includes(detail.id))
        const year = item.publishedDate.slice(0, 4) || item.year || '—'
        return <div key={item.id} className="book-arrival"><button type="button" className="publication-book"
          data-testid="publication-book" aria-label={`查看成果 ${item.title}`} aria-haspopup="dialog" title={`${item.title}\n${item.authors}\n${item.journal} · ${item.publishedDate}`}
          data-artwork-origin={selection?.id === item.id || undefined}
          aria-expanded={open && selection?.id === item.id}
          onClick={event => showDetails(item, event.currentTarget)}>
          <span className="publication-cover-stage"><span className="publication-cover">{art && (!showPages || !item.sourcePath)
            ? <img className="edition-thumbnail" src={art.image} alt="" loading="lazy" draggable={false}/>
            : <PdfCover paper={item}/>}</span></span>
          <span className="publication-card-copy">
            <strong className="publication-card-title">{item.title}</strong>
            <span className="publication-card-byline"><Users size={15} aria-hidden="true"/><span className="publication-card-authors">{item.authors || '作者待补充'}</span></span>
          </span>
          <span className="publication-card-venue-strip"><BookOpen size={18} aria-hidden="true"/><span className="publication-card-venue">{item.journal || '期刊 / 会议待补充'}</span></span>
          <span className="publication-card-bottom">
            <span className="publication-card-meta"><span className="publication-card-year"><CalendarDays size={14} aria-hidden="true"/>{year}</span>
              {item.casPartition && <span className="publication-card-grade">{item.casPartition}</span>}
              {item.jcrQuartile && <span className="publication-card-grade">{item.jcrQuartile}</span>}
              {honor && <span className="publication-card-honor"><Award size={13} aria-hidden="true"/>{honor.shortLabel}{item.honors.length > 1 ? ` +${item.honors.length - 1}` : ''}</span>}
            </span>
            <span className="publication-card-open">查看详情<ArrowRight size={16} aria-hidden="true"/></span>
          </span>
        </button></div>
      })}</div>}
    <Dialog.Root open={open && !!paper} onOpenChange={setOpen}>
      <AnimatePresence onExitComplete={() => { if (!open) setSelection(null) }}>
        {open && paper && <Dialog.Portal forceMount key={paper.id}>
          <Dialog.Overlay forceMount asChild><motion.div className="book-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.22 }} /></Dialog.Overlay>
          <Dialog.Content forceMount asChild aria-describedby={undefined} onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (!handingOff.current && trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
          }}>
            <motion.div className={sharedArtwork ? 'book-detail illustrated-detail' : 'book-detail'} data-testid="publication-detail"
              initial={sharedArtwork ? false : pose} animate={sharedArtwork ? {opacity:1} : { opacity: 1, scale: 1, x: 0, y: 0, rotateY: 0, rotateX: 0 }}
              exit={sharedArtwork ? {opacity:[1,1,0], transition:{times:[0,.96,1], duration:.3}}
                : { ...pose, opacity: 0, transition: { duration: reduced ? 0 : .2, ease: departureEase } }}
              transition={{ type: 'tween', duration: reduced ? 0 : .4, ease: arrivalEase }}>
              {edition ? <EditionPreview paper={paper} edition={edition} initialPage={showPages} source={sharedArtwork && selection ? selection : undefined}/> : paper.sourcePath && <div className="book-detail-preview">
                <span className="book-detail-edition">{paper.publishedDate.slice(0, 4)}</span>
                <div className="book-title-page"><PdfCover key={paper.id} paper={paper} /></div>
              </div>}
              <div className="book-detail-information">
                <div className="book-detail-scroll">
                  <Dialog.Title className="book-detail-title">{paper.title}</Dialog.Title>
                  <dl className="book-detail-metadata">
                    <div className="wide"><dt>作者</dt><dd>{paper.authors || '暂未填写'}</dd></div>
                    <div className="wide"><dt>期刊 / 会议</dt><dd>{paper.journal || '暂未填写'}</dd></div>
                    <div><dt>发表时间</dt><dd>{paper.publishedDate || paper.year || '暂未填写'}</dd></div>
                    <div><dt>期刊分区</dt><dd>{paper.casPartition || '暂未填写'}</dd></div>
                    <div><dt>JCR 分区</dt><dd>{paper.jcrQuartile || '暂未填写'}</dd></div>
                    <div className="wide"><dt>DOI</dt><dd className="book-detail-doi">{paper.doi || '暂未填写'}</dd></div>
                    <div className="wide"><dt>论文荣誉</dt><dd className="book-detail-honors">{paper.honors.length ? paper.honors.map((honor) => {
                      const detail = publicationHonorDetails.find((item) => item.id === honor)
                      if (!detail) return null
                      const Icon = detail.icon
                      return <span key={honor} className="publication-honor-badge" data-honor={honor}><Icon size={14} />{detail.label}</span>
                    }) : '暂未填写'}</dd></div>
                    {paper.notes && <div className="wide"><dt>成果备注</dt><dd className="book-detail-notes">{paper.notes}</dd></div>}
                  </dl>
                </div>
                <div className="book-detail-actions">
                  {paper.sourcePath ? <Button variant="primary" onClick={() => closeFor(() => useLibrary.getState().openPaper(paper.id))}><BookOpen size={16} />阅读论文</Button>
                    : <Button variant="primary" onClick={() => closeFor(() => edit(paper.id))}><BookOpen size={16} />补充 PDF</Button>}
                  {paper.sourcePath && <Button className="button-translation" disabled={['queued', 'translating'].includes(paper.translationStatus)}
                    onClick={() => closeFor(() => paper.translatedPath ? useLibrary.getState().openPaper(paper.id, 'translated') : translate(paper))}>
                    {['queued', 'translating'].includes(paper.translationStatus) ? <span className="tiny-spinner" /> : <Languages size={16} />}
                    {paper.translatedPath ? '阅读译文' : paper.translationStatus === 'queued' ? '等待翻译' : paper.translationStatus === 'translating' ? '翻译中…' : ['failed', 'interrupted'].includes(paper.translationStatus) ? '重试翻译' : '翻译论文'}
                  </Button>}
                  <Button onClick={() => closeFor(() => edit(paper.id))}><Pencil size={15} />编辑发表信息</Button>
                  <CompactCompanion />
                </div>
              </div>
              <Dialog.Close asChild><button className="book-detail-close" aria-label="关闭成果详情"><X size={19} /></button></Dialog.Close>
            </motion.div>
          </Dialog.Content>
        </Dialog.Portal>}
      </AnimatePresence>
    </Dialog.Root>
  </div>
}
