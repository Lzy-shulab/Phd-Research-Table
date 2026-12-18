import { useEffect, useEffectEvent } from 'react'
import { useWorkbench, type RecordRequest } from '../stores/workbench'
import { useLibrary } from '../stores/library'
import { PAPER_DAILY_FOLDER } from '../../shared/paper-daily'
import type { Paper } from '../../shared/types'

// A destination can still be loading its UI when a search result is chosen.
// Consume the request once, from the active workspace after it has mounted.
export function useRecordRequest(section: RecordRequest['section'], open: (request: RecordRequest) => void) {
  const pending = useWorkbench(state => state.pendingRecord)
  const show = useEffectEvent(open)
  useEffect(() => {
    if (pending?.section !== section || useWorkbench.getState().pendingRecord !== pending) return
    useWorkbench.setState({ pendingRecord: null })
    show(pending)
  }, [pending, section])
}

export function openPaperLink(paper: Paper) {
  const workbench = useWorkbench.getState()
  const library = useLibrary.getState()
  const section = paper.collection === 'publication' ? 'outputs' : 'literature'
  if (paper.sourcePath) {
    workbench.setSection(section)
    library.openPaper(paper.id)
  } else {
    if (section === 'literature' && library.folderId === PAPER_DAILY_FOLDER) library.selectFolder('all')
    workbench.openRecord({ section, id: paper.id })
  }
}
