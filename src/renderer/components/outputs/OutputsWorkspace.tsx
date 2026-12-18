import { DeskCompanion } from '../art/DeskCompanion'
import { motionPolicy } from '../../lib/motion-preference'
import { useShallow } from 'zustand/react/shallow'
import { useRecordRequest } from '../../hooks/use-record-request'
import { useMemo, useRef, useState } from 'react'
import { Download, FileText, GalleryHorizontalEnd, LayoutGrid, Library, List, Plus, Search, X } from 'lucide-react'
import { libraryAction, useLibrary } from '../../stores/library'
import { useWorkbench } from '../../stores/workbench'
import { SegmentedControl } from '../ui/SegmentedControl'
import { Button } from '../ui/button'
import { PdfReader } from '../literature/PdfReader'
import { PublicationDialog } from './PublicationDialog'
import { TranslationQueue } from '../literature/TranslationQueue'
import { TranslationSettings } from '../literature/TranslationSettings'
import { PublicationBookcase } from './PublicationBookcase'
import { PublicationList } from './PublicationList'
import type { Paper, PublicationInput } from '../../../shared/types'

export function OutputsWorkspace() {
  const gallery = useRef<HTMLElement>(null)
  const index = useRef<HTMLElement>(null)
  const { papers, outputYear, outputJournal, filterOutputs, loaded, loadError } = useLibrary(useShallow(({ papers, outputYear, outputJournal, filterOutputs, loaded, loadError }) => ({
    papers, outputYear, outputJournal, filterOutputs, loaded, loadError
  })))
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [seed, setSeed] = useState<{ values: Partial<PublicationInput>; sourceSubmissionId: string } | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [layout, setLayout] = useState<'fan' | 'grid'>('fan')
  const [translationSettings, setTranslationSettings] = useState(false)
  const translate = async (paper: Paper) => {
    try {
      const result = await window.workbench.translationHealth()
      if (!result.ok) { useWorkbench.getState().notify(result.error.message); return }
      if (!result.data.installed || !result.data.configured) {
        setTranslationSettings(true)
        useWorkbench.getState().notify(result.data.message, 'info')
        return
      }
      await libraryAction(window.workbench.retryTranslation(paper.id), '已加入翻译队列。')
    } catch { useWorkbench.getState().notify('暂时无法启动翻译，请重试。') }
  }
  useRecordRequest('outputs', request => {
    setSeed(request.seed ?? null)
    setEditing(request.id)
  })
  const publications = useMemo(() => papers.filter(p => p.collection === 'publication')
    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate) || b.addedAt.localeCompare(a.addedAt)), [papers])
  const order = useMemo(() => new Map(publications.map((paper, i) => [paper.id, i])), [publications])
  const filtered = publications
    .filter(
      (p) =>
        (outputYear === 'all' || p.publishedDate.startsWith(outputYear)) &&
        (outputJournal === 'all' || p.journal === outputJournal) &&
        `${p.title} ${p.authors} ${p.journal} ${p.doi}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())
    )
  if (sort === 'title') filtered.sort((a, b) => a.title.localeCompare(b.title))
  const journalCount = new Set(publications.map((p) => p.journal)).size
  const jumpTo = (element: HTMLElement | null) => {
    if (!element) return
    element.focus({ preventScroll: true })
    element.scrollIntoView({ block: 'start', behavior: motionPolicy.matches ? 'instant' : 'smooth' })
  }
  const selected = papers.find((p) => p.id === editing)
  return (
    <main className="literature-workspace outputs-workspace">
      <header className="workspace-header library-header">
        <div>
          
          <div className="heading-line">
            <h1>科研成果</h1>
            <span className="library-count">{publications.length} 篇</span>
          </div>
          
        </div>
        <DeskCompanion section="outputs" />
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus size={17} />
          添加成果
        </Button>
      </header>
      <div className="library-toolbar">
        <label className="library-search">
          <Search size={17} />
          <input
            aria-label="搜索科研成果"
            placeholder="搜索标题、作者、期刊或 DOI"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && <button aria-label="清除成果搜索" onClick={() => setQuery('')}><X size={15} /></button>}
        </label>
        <select aria-label="科研成果排序" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">发表时间由近到远</option>
          <option value="title">标题排序</option>
        </select>
        <Button variant="ghost" onClick={() => void window.workbench.exportPublications('bibtex')}><Download size={14} />BibTeX</Button>
        <Button variant="ghost" onClick={() => void window.workbench.exportPublications('csv')}><Download size={14} />CSV</Button>
      </div>
      <TranslationQueue papers={publications} />
      <div className="library-scroll">
        <section className="bookcase-heading" tabIndex={-1} ref={gallery} aria-label="已发表成果">
          <div>
            <Library size={18} strokeWidth={1.5} />
            <strong>已发表成果</strong>
            <span>{journalCount} 种期刊 / 会议</span>
          </div>
          {filtered.length > 0 && <div className="output-views">
            <SegmentedControl className="view-switch" value={layout} label="科研成果视图">
              <button aria-pressed={layout === 'fan'} onClick={() => setLayout('fan')}><GalleryHorizontalEnd size={16} />扇形</button>
              <button aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><LayoutGrid size={16} />平铺</button>
            </SegmentedControl>
            <Button variant="ghost" onClick={() => jumpTo(index.current)}><List size={16} />查看索引</Button>
          </div>}
        </section>
        {(outputYear !== 'all' || outputJournal !== 'all') && (
          <div className="output-filter-summary">
            <span>
              {[
                outputYear !== 'all' && `${outputYear} 年`,
                outputJournal !== 'all' && outputJournal
              ]
                .filter(Boolean)
                .join(' · ')}{' '}
              · {filtered.length} 篇
            </span>
            <button onClick={() => filterOutputs('all', 'all')}>清除筛选</button>
          </div>
        )}
        {loadError ? (
          <div className="empty-state">
            <p role="alert">{loadError}</p>
            <Button onClick={() => void useLibrary.getState().load()}>重试</Button>
          </div>
        ) : !loaded ? (
          <div className="empty-state">正在读取科研成果…</div>
        ) : filtered.length ? (
          <>
            <PublicationBookcase layout={layout} order={order} papers={filtered} edit={setEditing} translate={(paper) => void translate(paper)} />
            <PublicationList papers={filtered} edit={setEditing} ref={index} onBack={() => jumpTo(gallery.current)} />
          </>
        ) : (
          <div className="library-empty">
            <div className="empty-paper-stack">
              <FileText size={46} strokeWidth={1} />
            </div>
            <h2>{publications.length ? '没有符合条件的成果' : '让发表的成果，有自己的位置'}</h2>
            
            {publications.length ? (
              <Button
                onClick={() => {
                  filterOutputs('all', 'all')
                  setQuery('')
                }}
              >
                清除筛选
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setEditing('new')}>
                <Plus size={16} />
                添加第一项成果
              </Button>
            )}
          </div>
        )}
      </div>
      {editing && (
        <PublicationDialog key={`${editing}:${seed?.sourceSubmissionId ?? ''}`} paper={selected} seed={editing === 'new' ? seed?.values : undefined} sourceSubmissionId={editing === 'new' ? seed?.sourceSubmissionId : undefined} onClose={() => { setEditing(null); setSeed(null) }} />
      )}
      <PdfReader />
      {translationSettings && <TranslationSettings onClose={() => setTranslationSettings(false)} />}
    </main>
  )
}
