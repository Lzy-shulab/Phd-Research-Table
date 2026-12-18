import { SettingsHeading } from './SettingsHeading'
import { useState, type CSSProperties } from 'react'
import { Check, Monitor, Moon, Orbit, Palette, PanelBottomClose, PanelLeftClose, Quote, Rows3, Sun, Type } from 'lucide-react'
import { SegmentedControl } from '../ui/SegmentedControl'
import { useInterface } from '../../stores/interface'
import { useWorkbench } from '../../stores/workbench'
import { fontSizes, motionPreferences, type MotionPreference } from '../../../shared/interface'
import { useMotionPreference, useReducedMotion } from '../../hooks/use-reduced-motion'

const sizeLabels = ['较小', '默认', '较大', '特大']
const motionLabels = { system: '跟随系统', full: '完整动效', reduced: '减少动效' }

function MotionSetting() {
  const preference = useMotionPreference()
  const reduced = useReducedMotion()
  const [error, setError] = useState('')
  const choose = async (option: MotionPreference) => {
    setError('')
    try {
      const result = await window.workbench.setMotionPreference(option)
      if (!result.ok) setError(result.error.message)
    } catch { setError('动效设置未能保存，请重试。') }
  }
  const hint = preference === 'system'
    ? `工作台和便签跟随系统，当前使用${reduced ? '减少动效' : '完整动效'}。`
    : reduced ? '减少工作台和便签的位移与缩放，保留选中反馈。' : '工作台和便签使用完整动效，不改变系统设置。'
  return <div className="appearance-setting motion-setting">
    <div className="appearance-setting-heading"><Orbit aria-hidden="true" className="setting-type-icon" /><h3>界面动效</h3></div>
    <SegmentedControl className="appearance-segments motion-options" label="界面动效" value={preference}>
      {motionPreferences.map(option => <button key={option} type="button" aria-pressed={preference === option}
        onClick={() => void choose(option)}>{motionLabels[option]}</button>)}
    </SegmentedControl>
    <p className={error ? 'field-error' : undefined} role="status">{error || hint}</p>
  </div>
}

export function AppearanceSettings() {
  const { preferences, loaded, saving, uploading, error, update } = useInterface()
  const appearance = useWorkbench((state) => state.appearance)
  const setAppearance = useWorkbench((state) => state.setAppearance)
  return <section className="appearance-section" id="appearance-settings" aria-labelledby="appearance-heading">
    <SettingsHeading icon={Palette} title="外观与显示" id="appearance-heading"></SettingsHeading>
    <div className="appearance-card">
      <div className="appearance-setting background-setting">
        <div className="appearance-setting-heading"><h3>软件背景</h3></div>
        <div className="background-options" role="group" aria-label="软件背景">
          {([{ id: 'system', label: '跟随系统', wallpaper: 'system', icon: Monitor }, { id:'light', label:'日光白', wallpaper:'default', icon:Sun }, { id:'dark', label:'极夜黑', wallpaper:'midnight', icon:Moon }] as const).map(({ id, label, wallpaper, icon:Icon }) => <button key={id} className={id === 'system' ? 'background-option follow-system-button' : 'background-option'} disabled={!loaded || saving} aria-pressed={appearance === id} aria-label={id === 'system' ? label : `${label}背景`} onClick={() => void setAppearance(id === 'system' && appearance === 'system' ? (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light') : id)}>
            <span aria-hidden="true" className={`background-preview wallpaper-${wallpaper}`}>
              <span className="background-preview-panel"><span className="mini-rail"/><i /><i /><i /></span>
              {id === 'system' && <span className="background-preview-panel split-preview"><i /><i /><i /></span>}
              {appearance === id && <span className="background-check"><Check size={14} /></span>}</span>
            <span className="background-option-label"><Icon size={16}/>{label}</span>
          </button>)}
        </div>
      </div>
      <div className="appearance-setting opacity-setting">
        <div className="appearance-setting-heading"><div><h3>页面透明度</h3></div><output htmlFor="panel-transparency">{100 - preferences.panelOpacity}%</output></div>
        <input id="panel-transparency" aria-label="页面透明度" type="range" style={{ '--value': (100 - preferences.panelOpacity) * 1.25 + '%' } as CSSProperties} min="0" max="80" step="1" value={100 - preferences.panelOpacity} disabled={!loaded || uploading} onChange={(event) => void update({ panelOpacity: 100 - Number(event.target.value) })} />
        <div className="opacity-labels"><span>不透明</span><button onClick={() => void update({ panelOpacity: 95 })}>恢复默认</button><span>更通透</span></div>
      </div>
      <div className="appearance-setting font-setting">
        <div className="appearance-setting-heading"><div><h3>界面字号</h3></div><Type size={20} className="setting-type-icon" /></div>
        <SegmentedControl className="font-size-options" value={String(preferences.fontSize)} label="界面字号">
          {fontSizes.map((size, index) => <button key={size} disabled={!loaded || uploading} aria-pressed={preferences.fontSize === size} aria-label={`${sizeLabels[index]}字号 ${size}`} onClick={() => void update({ fontSize: size })}>
            <span className={`font-sample font-sample-${size}`}>{sizeLabels[index]}</span><small>{size}</small>
          </button>)}
        </SegmentedControl>
        <div className="font-reading-preview"><strong>研究计划与文献笔记</strong><span>PDF 原文使用阅读器内的独立缩放。</span></div>
      </div>
      <MotionSetting />
      <div className="appearance-setting density-setting">
        <div className="appearance-setting-heading"><div><h3>工作区密度</h3></div><Rows3 size={20} className="setting-type-icon" /></div>
        <div className="display-toggle-grid">
          <button type="button" aria-pressed={preferences.compactMode} onClick={() => void update({ compactMode: !preferences.compactMode })}><Rows3 size={16} /><span><strong>紧凑模式</strong><small>{preferences.compactMode ? '已启用' : '舒适布局'}</small></span></button>
          <button type="button" aria-pressed={preferences.sidebarCollapsed} onClick={() => void update({ sidebarCollapsed: !preferences.sidebarCollapsed })}><PanelLeftClose size={16} /><span><strong>收起侧栏</strong><small>{preferences.sidebarCollapsed ? '已收起' : '已展开'}</small></span></button>
          <button type="button" aria-pressed={preferences.encouragementHidden} onClick={() => void update({ encouragementHidden: !preferences.encouragementHidden })}><Quote size={16} /><span><strong>隐藏每日鼓励语</strong><small>{preferences.encouragementHidden ? '已隐藏' : '正在显示'}</small></span></button>
          <button type="button" aria-pressed={preferences.dockAutoHide} onClick={() => void update({ dockAutoHide: !preferences.dockAutoHide })}><PanelBottomClose size={16} /><span><strong>自动隐藏 Dock</strong><small>{preferences.dockAutoHide ? '移至底缘时显示' : '始终显示'}</small></span></button>
        </div>
      </div>
    </div>
    <div className="appearance-feedback" role="status">{error ? <span className="field-error">{error}</span> : saving ? '正在保存外观…' : <><Check size={14} />已保存</>}</div>
  </section>
}
