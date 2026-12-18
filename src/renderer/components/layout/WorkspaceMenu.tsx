import { useState } from 'react'
import { Check, Dock, EyeOff, LayoutGrid } from 'lucide-react'
import { modules } from '../../app/modules'
import { useInterface } from '../../stores/interface'
import { useWorkbench } from '../../stores/workbench'
import { Dialog } from '../ui/dialog'
import { WorkspaceGlyph } from '../ui/WorkspaceGlyph'

export function WorkspaceMenu() {
  const [open,setOpen] = useState(false)
  const section = useWorkbench(s => s.section)
  const hidden = useInterface(s => s.preferences.hiddenDockSections)
  if (!hidden.length) return null
  return <>
    <button type="button" className="workspace-menu-trigger" title="所有页面" aria-label="所有页面"
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <LayoutGrid size={16} /><span>所有页面</span>
    </button>
    <Dialog title="所有页面" className="workspace-menu" open={open} onOpenChange={setOpen}>
      <div className="workspace-menu-items">
        {modules.map(({id, label}) => <button key={id} type="button"
          aria-current={section === id ? 'page' : undefined} aria-label={label}
          onClick={() => {setOpen(false); useWorkbench.getState().setSection(id)}}>
          <WorkspaceGlyph section={id}/><span className="workspace-menu-label">{label}</span>
          {hidden.includes(id) && <span className="workspace-menu-hidden"><EyeOff size={14}/>底栏已隐藏</span>}
          {section === id && <Check size={16}/>}
        </button>)}
      </div>
      <button type="button" className="workspace-menu-edit" onClick={() => {
        setOpen(false)
        useWorkbench.setState({section:'settings', selectedTaskId:null, pendingRecord:null, settingsTarget:'dock'})
      }}><Dock size={17}/>自定义底部导航栏</button>
    </Dialog>
  </>
}
