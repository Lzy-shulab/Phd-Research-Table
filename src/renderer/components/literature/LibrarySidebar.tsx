import { useShallow } from 'zustand/react/shallow'
import { indexFolders } from '../../lib/library-folders'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Folder, Library, MoreHorizontal, Plus, Rss } from 'lucide-react'
import { motion } from 'motion/react'
import type { LibraryFolder } from '../../../shared/types'
import { ARXIV_LIBRARY_FOLDER } from '../../../shared/arxiv'
import { PAPER_DAILY_FOLDER } from '../../../shared/paper-daily'
import { useLibrary } from '../../stores/library'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { FolderDialog } from './FolderDialog'
import { Disclosure } from '../ui/disclosure'

const flap = 'M1.5 11.5Q1.5 9.5 3.5 9.5H21Q23 9.5 22.8 11.5L21.7 18Q21.3 21 18.5 21H4Q1 21 1.1 18Z'

function FolioIcon() {
  return <svg className="folio-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path d="M1 6Q1 3.7 3.5 3.7H8Q9.2 3.7 10 4.6L11.5 6H20Q22 6 22 8V18Q22 21 19 21H4Q1 21 1 18Z" fill="currentColor" />
    <g className="folio-sheet">
      <rect x="3.3" y="7.5" width="16.8" height="11" rx="1.6" fill="#fff" />
      <path d="M5.6 10h8m-8 2.5h11" stroke="currentColor" strokeOpacity=".54" strokeLinecap="round"/>
    </g>
    <g className="folio-flap">
      <path d={flap} fill="currentColor" />
      <path d={flap} fill="#fff" fillOpacity=".23"/>
      <path d="M2 11.6Q2 10 3.6 10H21Q22.3 10 22.3 11.5" stroke="#fff" strokeOpacity=".66"/>
    </g>
  </svg>
}

export function LibrarySidebar() {
  const { folders, papers, arxiv, paperDaily, journalFolderLabels, folderId, selectFolder, loaded } = useLibrary(useShallow(({ folders, papers, arxiv, paperDaily, journalFolderLabels, folderId, selectFolder, loaded }) => ({
    folders, papers, arxiv, paperDaily, journalFolderLabels, folderId, selectFolder, loaded
  })))
  const labelCandidates = useMemo(() => JSON.stringify(folders.map(folder => [folder.id, folder.name, journalFolderLabels[folder.id]])), [folders, journalFolderLabels])
  useEffect(() => {
    if (loaded) void window.workbench.refreshJournalAbbreviations()
  }, [loaded, labelCandidates])
  const [dialog, setDialog] = useState<{ folder?: LibraryFolder; parentId?: string | null } | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const tree = useMemo(() => indexFolders(folders), [folders])
  const counts = useMemo(() => {
    const totals = new Map<string, number>()
    for (const paper of papers) {
      let id = paper.folderId
      for (let depth = 0; id && depth < tree.byId.size; depth++) {
        totals.set(id, (totals.get(id) ?? 0) + 1)
        id = tree.byId.get(id)?.parentId ?? null
      }
    }
    return totals
  }, [papers, tree])
  const row = (folder: LibraryFolder, depth = 0) => {
    const children = tree.children.get(folder.id) ?? []
    const selected = folderId === folder.id
    return <div key={folder.id}>
      <div className={cn('folder-row', selected && 'selected')} style={{ paddingLeft: `${depth * 13 + 4}px` }}>
        <button className="folder-expand" aria-label={`${collapsed.has(folder.id) ? '展开' : '收起'} ${folder.name}`}
          aria-expanded={children.length ? !collapsed.has(folder.id) : undefined} aria-controls={children.length ? `folder-children-${folder.id}` : undefined}
          disabled={!children.length} onClick={() => setCollapsed((previous) => {
            const next = new Set(previous); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next
          })}>{children.length > 0 && <ChevronRight size={12} />}</button>
        <button className="folder-name" aria-current={selected ? 'page' : undefined} onClick={() => selectFolder(folder.id)} title={folder.name}>
          <FolioIcon/><span>{journalFolderLabels[folder.id] || folder.name}</span>
          <small>{counts.get(folder.id) ?? 0}</small>
        </button>
        {depth < 2 && <button className="folder-add-child" aria-label={`在 ${folder.name} 下新建子文件夹`} title="新建子文件夹" onClick={() => setDialog({ parentId: folder.id })}><Plus size={14} /></button>}
        <button className="folder-more" aria-label={`管理文件夹 ${folder.name}`} onClick={() => setDialog({ folder })}><MoreHorizontal size={15} /></button>
      </div>
      {!!children.length && <Disclosure id={`folder-children-${folder.id}`} open={!collapsed.has(folder.id)}>{children.map(child => row(child, depth + 1))}</Disclosure>}
    </div>
  }
  return <>
    <nav className="library-nav" aria-label="文献文件夹">
      {[{ id: 'all', name: '全部文献', icon: Library, count: papers.filter((p) => p.collection !== 'publication').length },
        { id: 'unfiled', name: '未分类', icon: Folder, count: papers.filter((p) => p.collection === 'library' && !p.folderId).length },
        { id: 'arxiv', name: 'Arxiv Daily', icon: Rss, count: arxiv.candidates.length },
        { id: PAPER_DAILY_FOLDER, name: 'Paper Daily', icon: Rss, count: paperDaily.entries.filter(paper => !paper.favorite).length }].map((item) =>
        <button key={item.id} aria-current={folderId === item.id ? 'page' : undefined} className={cn('sidebar-link', folderId === item.id && 'selected')} onClick={() => selectFolder(item.id)}>
          {folderId === item.id && <motion.span className="nav-selection" layoutId="library-selection" />}
          <item.icon size={17} /><span>{item.name}</span><small className="nav-count">{item.count}</small>
        </button>)}
    </nav>
    <div className="sidebar-section-label"><span>我的文件夹</span>
      <Button variant="ghost" className="icon-button small" aria-label="新建文献文件夹" onClick={() => setDialog({ parentId: null })}><Plus size={15} /></Button>
    </div>
    <div className="folder-tree">
      <div className={cn('folder-row', folderId === ARXIV_LIBRARY_FOLDER && 'selected')}>
        <span className="folder-expand" />
        <button className="folder-name" aria-current={folderId === ARXIV_LIBRARY_FOLDER ? 'page' : undefined} onClick={() => selectFolder(ARXIV_LIBRARY_FOLDER)} title="Arxiv Daily 收藏的文献">
          <FolioIcon/><span>arXiv 收藏</span>
          <small>{papers.filter(paper => paper.collection === 'arxiv').length}</small>
        </button>
        <span className="folder-actions-placeholder" aria-hidden="true" />
      </div>
      {tree.children.get(null)?.map((folder) => row(folder))}
    </div>
    <button className="new-project" onClick={() => setDialog({ parentId: null })}><Plus size={15} />新建文件夹</button>
    
    {dialog && <FolderDialog key={dialog.folder?.id ?? `new-${dialog.parentId ?? 'root'}`} folder={dialog.folder} parentId={dialog.parentId} onClose={() => setDialog(null)} />}
  </>
}
