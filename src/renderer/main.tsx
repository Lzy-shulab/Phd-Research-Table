import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './app/App'
import './styles/workbench.css'
import '../interface/control-light'
import { motionReady } from './lib/motion-preference'
import { useWorkbench } from './stores/workbench'
import { useLibrary } from './stores/library'

const entry = new URLSearchParams(location.search)
if (entry.get('section') === 'literature' || entry.has('paper')) useWorkbench.setState({ section: 'literature' })
else if (entry.get('section') === 'submissions') useWorkbench.setState({ section: 'submissions' })
const entryPaper = entry.get('paper')
if (entryPaper) useLibrary.getState().openPaper(entryPaper, entry.get('variant') === 'translated' ? 'translated' : 'source', undefined, undefined, true)

void motionReady.then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><App /></React.StrictMode>
  )
})
