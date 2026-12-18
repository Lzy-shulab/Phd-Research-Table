import { Dock, Eye, EyeOff } from 'lucide-react'
import type { Section } from '../../../shared/types'
import { modules } from '../../app/modules'
import { useInterface } from '../../stores/interface'
import { SettingsHeading } from './SettingsHeading'
import { WorkspaceGlyph } from '../ui/WorkspaceGlyph'

export function DockSettings() {
  const hidden = useInterface(s => s.preferences.hiddenDockSections)
  const loaded = useInterface(s => s.loaded)
  const update = useInterface(s => s.update)
  const toggle = (id: Section) => void update({
    hiddenDockSections: hidden.includes(id) ? hidden.filter(item => item !== id) : [...hidden,id]
  })

  return <section className="appearance-section" id="dock-settings" aria-labelledby="dock-settings-heading">
    <SettingsHeading icon={Dock} title="底部导航栏" id="dock-settings-heading">
      <p>选择常用页面。隐藏后，仍能从标题栏的“所有页面”打开。</p>
    </SettingsHeading>
    <div className="appearance-card dock-preferences">
      <div className="dock-options">
        {modules.map(({ id, label }) => {
          const visible = !hidden.includes(id)
          const Status = visible ? Eye : EyeOff
          return <button type="button" key={id} role="switch" aria-checked={visible} disabled={!loaded}
            aria-label={'在底栏显示' + label} title={(visible ? '隐藏' : '显示') + label} onClick={() => toggle(id)}>
            <WorkspaceGlyph className="dock-option-glyph" section={id} />
            <span>{label}</span>
            <Status key={String(visible)} size={17} className="dock-eye" aria-hidden="true"/>
          </button>
        })}
      </div>
      <div className="dock-option-footer">
        <span role="status">已显示 {modules.length - hidden.length} / {modules.length} 个页面</span>
        <button type="button" disabled={!hidden.length || !loaded} onClick={() => void update({hiddenDockSections: []})}>全部显示</button>
      </div>
    </div>
  </section>
}
