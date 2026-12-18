import React from 'react'
import ReactDOM from 'react-dom/client'
import './desktop-surface.css'
import '../../interface/control-light'
import '../../interface/garden.css'
import './glass.css'
import { Panel } from './WidgetRouter'
import { motionReady } from '../lib/motion-preference'
import { CompanionChat } from '../../interface/use-companion-chat'

void motionReady.then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <CompanionChat.Provider value={() => { void window.workbench.openWorkbench('codex') }}>
        <Panel />
      </CompanionChat.Provider>
    </React.StrictMode>
  )
})
