import { DeskCompanion } from '../art/DeskCompanion'
import { SegmentedControl } from '../ui/SegmentedControl'
import { useShallow } from 'zustand/react/shallow'
import { useRecordRequest } from '../../hooks/use-record-request'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { indexFolders } from '../../lib/library-folders'
import { GalleryHorizontalEnd, BookOpen, BookOpenText, FileText, FolderOpen, Languages, MoreHorizontal, Plus, RefreshCw, Search, Settings2, Upload, Download, LayoutGrid, List, X } from 'lucide-react'
import type { Paper } from '../../../shared/types'
import { libraryAction, useLibrary } from '../../stores/library'
import { useWorkbench } from '../../stores/workbench'
import { Button } from '../ui/button'
import { CatalogCover, CatalogGrid } from './CatalogSlip'
import { PdfReader } from './PdfReader'
import { LiteratureCarousel, type Introduce } from './LiteratureCarousel'
import { PaperIntroduction, type IntroductionOrigin } from './PaperIntroduction'
import { bindingFor } from '../../lib/literature-carousel'
import { PaperDialog } from './PaperDialog'
import { ImportDialog } from './ImportDialog'
import { TranslationSettings } from './TranslationSettings'
import { ArxivDailyPanel } from './ArxivDailyPanel'
import { requestMetadata, useMetadataJobs } from '../../lib/metadata'
import { TranslationQueue } from './TranslationQueue'
import { PaperOverviewDialog } from './PaperOverviewDialog'
import { useLibraryLayout } from '../../hooks/use-library-layout'
import { ARXIV_LIBRARY_FOLDER } from '../../../shared/arxiv'
import { JournalRanks } from './JournalRanks'
import { PAPER_DAILY_FOLDER } from '../../../shared/paper-daily'
import { PaperDailyPanel } from './PaperDailyPanel'

const PaperCard = memo(function PaperCard({ paper, folder, introduce, onEdit, onOverview, onTranslate }: {
  introduce: Introduce
  paper: Paper
  folder?: string
  onEdit: (id: string) => void
  onOverview: (id: string) => void
  onTranslate: (paper: Paper) => void
}) {
  const identifying = useMetadataJobs((state) => !!state.ids[paper.id])
  const live = useLibrary((state) => state.activeTranslationProgress.find(progress => progress.paperId === paper.id))
  const progress = paper.readingStatus === 'done' ? 100 : Math.min(99, paper.readProgress)
  const translating = ['queued', 'translating'].includes(paper.translationStatus)
  const failed = ['failed', 'interrupted'].includes(paper.translationStatus)
  const open = (trigger: HTMLButtonElement) => introduce(paper, trigger,
    trigger.closest('.paper-card')?.querySelector<HTMLButtonElement>('.paper-cover-button') ?? trigger)
  const translationLabel = paper.translationStatus === 'queued' ? '等待翻译' : paper.translationStatus === 'translating'
    ? `翻译中${live?.percent != null ? ` ${live.percent}%` : ''}` : failed ? '翻译重试' : '未翻译'
  return <article className="paper-card" data-paper-id={paper.id} data-reading-status={paper.readingStatus} data-testid="paper-card">
    <CatalogCover paper={paper} open={open} />
    <button className="paper-more" title="编辑文献" aria-label={`编辑文献 ${paper.title}`} onClick={() => onEdit(paper.id)}><MoreHorizontal size={18} /></button>
    <div className="paper-card-body">
      <button className="paper-title" aria-haspopup="dialog" onClick={e => open(e.currentTarget)}>{paper.title}</button>
      <p className="paper-authors" title={paper.authors}>{paper.authors || '作者信息待补充'}</p>
      <div className="paper-tags"><span title={paper.journal || folder || '未分类'}><FolderOpen size={13} /><span>{paper.journal || folder || '未分类'}</span></span>{paper.year && <small>{paper.year}</small>}</div>
      <JournalRanks journal={paper.journal} />
      {paper.collection === 'library' && <div className="paper-metadata-row" title={paper.metadataMessage}>
        {(identifying || paper.metadataStatus !== 'ready') && <span>{identifying ? <><span className="tiny-spinner" />正在识别资料…</> : paper.metadataStatus === 'failed' ? '资料识别未完成' : paper.metadataStatus === 'partial' ? '部分信息待补充' : '资料待识别'}</span>}
        <button disabled={identifying} aria-label={`自动识别文献信息 ${paper.title}`} onClick={() => void requestMetadata(paper)}><RefreshCw size={11} />{paper.metadataCheckedAt ? '重新识别' : '识别信息'}</button>
      </div>}
      {paper.arxivId && <p className="arxiv-paper-id" title={paper.abstract}>arXiv:{paper.arxivId} · {paper.publishedDate}</p>}
      {failed && <p className="paper-translation-error" title={paper.translationError}>{paper.translationError}</p>}
    </div>
    <div className="paper-card-actions">
        <button className="paper-action-source" onClick={() => useLibrary.getState().openPaper(paper.id, 'source')}><FileText size={13} />原文</button>
        {paper.translatedPath ? <button className="bilingual-button" title="已翻译，打开全文中英对照译文" onClick={() => useLibrary.getState().openPaper(paper.id, 'translated')}><Languages size={13} />已翻译</button>
          : <button className="paper-action-translate" disabled={translating} title={translating ? '全文翻译处理中' : failed ? paper.translationError : '未翻译，点击生成全文中英对照译文'} onClick={() => onTranslate(paper)}>{translating ? <span className="tiny-spinner" /> : <Languages size={13} />}{translationLabel}</button>}
        <button className="paper-action-overview" onClick={() => onOverview(paper.id)}><BookOpenText size={13} />中英摘要</button>
    </div>
    <div className="paper-progress-footer" title="上次位置与最远位置分开保存；读完状态由你确认。"><div><span>{paper.readingStatus === 'done' ? '已读完' : paper.readingStatus === 'reading' ? '阅读中' : '未读'}</span><strong>{progress}%</strong></div>
      <div className="paper-progress-track" role="progressbar" aria-label={`${paper.title} 阅读进度`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ transform: `scaleX(${progress / 100})` }} /></div>
    </div>
  </article>
})

export function LiteratureWorkspace() {
  const folderId = useLibrary((s) => s.folderId)
  const desktopReader = useLibrary((s) => s.reader?.fromDesktop)
  const returning = useLibrary((s) => s.returningToDesktop)
  if (desktopReader) return <PdfReader />
  if (returning) return null
  if (folderId === PAPER_DAILY_FOLDER) return <PaperDailyPanel />
  return <LiteratureContent key={folderId} />
}
function LiteratureContent() {
  const library = useLibrary(useShallow(({ arxiv, folderId, folders, journalRanks, load, loaded, loadError, papers, selectFolder }) => ({
    arxiv, folderId, folders, journalRanks, load, loaded, loadError, papers, selectFolder
  })))
  const journals = useMemo(() => JSON.stringify([...new Set(library.papers.map(paper => paper.journal))].sort()), [library.papers])
  useEffect(() => {
    if (library.journalRanks?.enabled && library.journalRanks.configured)
      void libraryAction(window.workbench.refreshJournalRanks(JSON.parse(journals) as string[]))
  }, [journals, library.journalRanks?.enabled, library.journalRanks?.configured])
  const isArxiv = library.folderId === 'arxiv'
  const isArxivLibrary = library.folderId === ARXIV_LIBRARY_FOLDER
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [day, setDay] = useState('all')
  const [importing, setImporting] = useState<{ paths?: string[] } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [overviewId, setOverviewId] = useState<string | null>(null)
  const [settings, setSettings] = useState(false)
  const [retrieving, setRetrieving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [batchFolder, setBatchFolder] = useState('')
  const { display, changeLayout, viewport, focused } = useLibraryLayout()
  const [origin, setOrigin] = useState<IntroductionOrigin | null>(null)
  const introduced = origin && library.papers.find(item => item.id === origin.id)
  // Bind colours in accession order, independent of sorting, folders and new arrivals.
  const bindings = useMemo(() => new Map(library.papers
    .filter(item => item.collection !== 'publication')
    .sort((a,b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id))
    .map((item, index) => [item.id, index])), [library.papers])
  const introduce = useCallback<Introduce>((item, trigger, card = trigger) => {
    focused.current = item.id
    const previewUrl = card.querySelector<HTMLImageElement>('.pdf-cover img')?.currentSrc
    setOrigin({id: item.id, trigger, card, previewUrl, binding: bindingFor(bindings.get(item.id) ?? 0)})
  }, [bindings, focused])
  const dragDepth = useRef(0)
  useRecordRequest('literature', request => setEditing(request.id))
  const tree = useMemo(() => indexFolders(library.folders), [library.folders])
  const folder = tree.byId.get(library.folderId)
  const scoped = useMemo(() => {
    if (isArxiv) return []
    if (isArxivLibrary) return library.papers.filter(p => p.collection === 'arxiv')
    const included = tree.branch(library.folderId)
    return library.papers.filter(p => p.collection !== 'publication' && (library.folderId === 'all'
      || (library.folderId === 'unfiled' ? p.collection === 'library' && !p.folderId : p.folderId && included.has(p.folderId))))
  }, [tree, library.folderId, library.papers, isArxiv, isArxivLibrary])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return scoped.filter((paper) => {
      if (isArxivLibrary && day !== 'all' && paper.collectedDate !== day) return false
      if (needle && !`${paper.title} ${paper.authors} ${paper.journal} ${paper.notes} ${paper.tags.join(' ')}`.toLowerCase().includes(needle)) return false
      if (filter === 'unread') return paper.readingStatus === 'unread'
      if (filter === 'reading') return paper.readingStatus === 'reading'
      if (filter === 'read') return paper.readingStatus === 'done'
      if (filter === 'translated') return paper.translationStatus === 'ready'
      if (filter === 'translating') return ['queued', 'translating'].includes(paper.translationStatus)
      if (filter === 'failed') return ['failed', 'interrupted'].includes(paper.translationStatus)
      return true
    }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title)
      : sort === 'recent' ? (b.lastReadAt ?? '').localeCompare(a.lastReadAt ?? '') : b.addedAt.localeCompare(a.addedAt))
  }, [scoped, query, isArxivLibrary, day, filter, sort])
  const selectedCanMove = selected.size > 0 && [...selected].every(id => library.papers.find(paper => paper.id === id)?.collection === 'library')
  const paper = library.papers.find((p) => p.id === editing)
  const overviewPaper = library.papers.find((p) => p.id === overviewId)
  const translate = useCallback(async (paper: Paper) => {
    const result = await window.workbench.translationHealth()
    if (!result.ok) { useWorkbench.getState().notify(result.error.message); return }
    if (!result.data.installed || !result.data.configured) {
      setSettings(true)
      useWorkbench.getState().notify(result.data.message, 'info')
      return
    }
    await libraryAction(window.workbench.retryTranslation(paper.id))
  }, [])
  const retrieve = async () => {
    if (retrieving || library.arxiv.running) return
    setRetrieving(true)
    try { await libraryAction(window.workbench.runArxivDaily(), '检索已启动，进度显示在候选列表上方。') }
    finally { setRetrieving(false) }
  }
  return <main className="literature-workspace" onDragEnter={(event) => {
    if (isArxiv || isArxivLibrary || !event.dataTransfer.types.includes('Files')) return; event.preventDefault(); dragDepth.current++; setDragging(true)
  }} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' } }}
    onDragLeave={(event) => { event.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false) } }} onDrop={(event) => {
      event.preventDefault(); dragDepth.current = 0; setDragging(false)
      if (isArxiv || isArxivLibrary) { useWorkbench.getState().notify('手动添加 PDF 请进入全部文献或其他文件夹。', 'info'); return }
      const files = Array.from(event.dataTransfer.files)
      const paths = files.filter((file) => /\.pdf$/i.test(file.name)).map((file) => window.workbench.droppedFilePath(file)).filter(Boolean)
      if (paths.length) setImporting({ paths })
      else useWorkbench.getState().notify('请拖入本机上的 PDF 文献文件。')
    }}>
    <header className="workspace-header library-header"><div>
      <div className="heading-line"><h1>{isArxiv ? 'Arxiv Daily' : isArxivLibrary ? 'arXiv 收藏' : folder?.name ?? (library.folderId === 'unfiled' ? '未分类' : '文献库')}</h1><span className="library-count">{isArxiv ? `${library.arxiv.candidates.length} 篇待筛选` : `${scoped.length} 篇`}</span></div>
      </div>
      <DeskCompanion section="literature" />
      <div className="workspace-actions"><Button variant="ghost" className="icon-button" title="文献翻译设置" aria-label="文献翻译设置" onClick={() => setSettings(true)}><Settings2 size={18} /></Button>
        {isArxiv ? <Button variant="primary" aria-busy={retrieving || library.arxiv.running} disabled={retrieving || library.arxiv.running} onClick={() => void retrieve()}>{retrieving || library.arxiv.running ? <span className="tiny-spinner" /> : <Download size={16} />}{retrieving || library.arxiv.running ? '检索中…' : '立即检索'}</Button>
          : isArxivLibrary ? <Button onClick={() => library.selectFolder('arxiv')}><Search size={16} />检索新文献</Button> : <Button variant="primary" onClick={() => setImporting({})}><Plus size={17} />添加文献</Button>}</div>
    </header>
    {!isArxiv && <div className="library-toolbar"><label className="library-search"><Search size={17} /><input aria-label="搜索文献" placeholder="搜索标题、作者、期刊或笔记" value={query} onChange={(e) => setQuery(e.target.value)} />
      {query && <button aria-label="清除文献搜索" onClick={() => setQuery('')}><X size={15} /></button>}</label>
      <select aria-label="文献状态筛选" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">全部状态</option><option value="unread">未读</option><option value="reading">阅读中</option><option value="read">已读完</option><option value="translated">已有中英对照</option><option value="translating">翻译中</option><option value="failed">翻译待重试</option></select>
      <select aria-label="文献排序" value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">最近添加</option><option value="recent">最近阅读</option><option value="title">标题排序</option></select>
      {isArxivLibrary && <select aria-label="收录日期" value={day} onChange={(e) => setDay(e.target.value)}><option value="all">全部收录日期</option>{[...new Set(scoped.map((p) => p.collectedDate))].sort().reverse().map((date) => <option key={date}>{date}</option>)}</select>}
      <SegmentedControl className="segmented-control view-switch" label="文献显示方式" value={display}>
        <button aria-pressed={display === 'cards'} onClick={() => changeLayout('cards')}><GalleryHorizontalEnd size={15} />卡片</button>
        <button aria-pressed={display === 'grid'} onClick={() => changeLayout('grid')}><LayoutGrid size={15} />平铺</button>
        <button aria-pressed={display === 'list'} onClick={() => changeLayout('list')}><List size={15} />列表</button>
      </SegmentedControl>
    </div>}
    {!isArxiv && display === 'list' && <div className="batch-toolbar"><label><input type="checkbox" checked={filtered.length > 0 && filtered.every((paper) => selected.has(paper.id))} onChange={(event) => setSelected(event.target.checked ? new Set(filtered.map((paper) => paper.id)) : new Set())} />选择当前结果</label><span>{selected.size} 篇已选</span><select aria-label="批量文献文件夹" disabled={!selectedCanMove} title={selectedCanMove ? undefined : 'arXiv 收藏的论文保留在原文件夹。请选择普通文献调整文件夹。'} value={batchFolder} onChange={(event) => setBatchFolder(event.target.value)}><option value="">移动到文件夹…</option><option value="unfiled">未分类</option>{library.folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Button disabled={!selectedCanMove || !batchFolder} onClick={async () => { for (const id of selected) { const result = await window.workbench.updatePaper(id, { folderId: batchFolder === 'unfiled' ? null : batchFolder }); if (!result.ok) { useWorkbench.getState().notify(result.error.message); return } } await library.load(); setSelected(new Set()) }}>批量移动</Button><select aria-label="批量阅读状态" defaultValue="" onChange={async (event) => { if (!event.target.value) return; for (const id of selected) { const result = await window.workbench.updatePaper(id, { readingStatus: event.target.value as Paper['readingStatus'] }); if (!result.ok) { useWorkbench.getState().notify(result.error.message); return } } await library.load(); setSelected(new Set()); event.target.value = '' }}><option value="">设置阅读状态…</option><option value="unread">未读</option><option value="reading">阅读中</option><option value="done">已读完</option></select></div>}
    <TranslationQueue papers={scoped} />
    <div className="library-scroll" ref={viewport}>
      {isArxiv && <ArxivDailyPanel retrieving={retrieving} />}
      {library.loadError ? <div className="empty-state"><p role="alert">{library.loadError}</p><Button onClick={() => void library.load()}><RefreshCw size={15} />重试</Button></div>
        : !library.loaded ? <div className="empty-state">正在读取文献库…</div>
        : isArxiv ? null : filtered.length ? display === 'list' && !isArxiv ? <div className="paper-compact-list" aria-label="文献紧凑列表">
          <div className="paper-compact-heading" aria-hidden="true">
            <span /><span>标题与作者</span><span>年份</span><span className="paper-list-journal">期刊</span><span>阅读状态</span><span className="paper-list-actions">操作</span>
          </div>
          {filtered.map((item) => <article key={item.id} className="paper-compact-row" data-paper-id={item.id}><input aria-label={`选择 ${item.title}`} type="checkbox" checked={selected.has(item.id)} onChange={(event) => setSelected((current) => { const next = new Set(current); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next })} /><button className="paper-compact-title" title={item.title} onClick={() => useLibrary.getState().openPaper(item.id)}><strong>{item.title}</strong><span>{item.authors || '作者待补充'}</span><span className="paper-title-ranks"><JournalRanks journal={item.journal} /></span></button><span className="paper-list-year">{item.year || '—'}</span><div className="paper-list-journal"><span title={item.journal}>{item.journal || '—'}</span><JournalRanks journal={item.journal} /></div><span className={`reading-status status-${item.readingStatus}`}>{item.readingStatus === 'done' ? '已读完' : item.readingStatus === 'reading' ? '阅读中' : '未读'}</span><div className="paper-list-actions"><Button onClick={() => useLibrary.getState().openPaper(item.id)}><BookOpen size={14} />阅读</Button><Button className="button-translation" disabled={['queued', 'translating'].includes(item.translationStatus)} onClick={() => item.translatedPath ? useLibrary.getState().openPaper(item.id, 'translated') : void translate(item)}><Languages size={14} />{item.translatedPath ? '译文' : item.translationStatus === 'queued' ? '排队中' : item.translationStatus === 'translating' ? '翻译中' : ['failed', 'interrupted'].includes(item.translationStatus) ? '重试' : '翻译'}</Button><Button variant="ghost" onClick={() => setEditing(item.id)}>编辑</Button></div></article>)}</div>
          : display === 'cards' ? <LiteratureCarousel key={filtered.map(p => p.id).join('|')} papers={filtered}
            bindings={bindings} folders={tree.byId} focused={focused} introduce={introduce} edit={setEditing}
            overview={setOverviewId} translate={translate} />
          : <CatalogGrid papers={filtered}>{filtered.map((item) => <PaperCard key={item.id} paper={item} introduce={introduce} folder={item.folderId ? tree.byId.get(item.folderId)?.name : undefined} onEdit={setEditing} onOverview={setOverviewId} onTranslate={translate} />)}</CatalogGrid>
        : <div className="library-empty"><div className="empty-paper-stack"><FileText size={46} strokeWidth={1} /></div>
          <h2>{scoped.length ? '没有找到符合条件的文献' : isArxivLibrary ? '收藏的 arXiv 文献会收录在这里' : '从一篇值得读的文献开始'}</h2>
          {scoped.length ? <Button onClick={() => { setQuery(''); setFilter('all'); setDay('all') }}>清除筛选</Button> : isArxivLibrary ? <Button onClick={() => library.selectFolder('arxiv')}><Search size={16} />前往检索</Button> : <Button variant="primary" onClick={() => setImporting({})}><Plus size={16} />添加第一篇文献</Button>}
        </div>}
      
    </div>
    {dragging && <div className="library-drop-overlay"><Upload size={40} /><h2>松开，添加到文献库</h2></div>}
    {origin && introduced && <PaperIntroduction key={introduced.id} paper={introduced} origin={origin} overviewOpen={overviewId === introduced.id}
      onClose={() => setOrigin(null)} onEdit={setEditing} onOverview={setOverviewId} onTranslate={translate} />}
    {importing && <ImportDialog paths={importing.paths} onClose={() => setImporting(null)} />}
    {paper && <PaperDialog key={paper.id} paper={paper} onClose={() => setEditing(null)} />}
    {overviewPaper && <PaperOverviewDialog key={`${overviewPaper.id}:${overviewPaper.title}`} paper={overviewPaper} onClose={() => setOverviewId(null)} />}
    {settings && <TranslationSettings onClose={() => setSettings(false)} />}
    <PdfReader introductionId={introduced?.id} />
  </main>
}
