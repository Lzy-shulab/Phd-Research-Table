import { SegmentedControl } from '../ui/SegmentedControl'
import { SettingsHeading } from './SettingsHeading'
import { useEffect, useRef, useState } from 'react'
import { Bot, Check, CheckCircle2, CircleAlert, Download, FileText, Languages, PlugZap, RefreshCw, Sparkles, SquareTerminal } from 'lucide-react'
import { assistantProviderLabels, assistantProviders, type AssistantProvider, type AssistantSettingsInput } from '../../../shared/assistant'
import { assistantConfigured, useAssistant } from '../../stores/assistant'
import { Button } from '../ui/button'
import type { TranslationHealth } from '../../../shared/types'
import type { CodexTranslationStatus } from '../../../shared/translation'

export function AssistantSettings() {
  const settings = useAssistant((state) => state.settings)
  const section = useRef<HTMLElement>(null)
  const [provider, setProvider] = useState<AssistantProvider>(() => settings?.activeProvider ?? 'siliconflow')
  const [drafts, setDrafts] = useState<Partial<Record<AssistantProvider, AssistantSettingsInput>>>({})
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const [translation, setTranslation] = useState<TranslationHealth | null>(null)
  const [codex, setCodex] = useState<CodexTranslationStatus | null>(null), [codexBusy, setCodexBusy] = useState(false), [codexError, setCodexError] = useState('')
  const readCodex = async () => {
    const result = await window.workbench.codexTranslationStatus()
    if (result.ok) { setCodex(result.data); setCodexError('') } else setCodexError(result.error.message)
  }
  useEffect(() => {
    // The CLI availability check starts a process. Defer it until the user
    // scrolls to this section, or navigates directly to assistant settings.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      void useAssistant.getState().load().then(() => setProvider(useAssistant.getState().settings?.activeProvider ?? 'siliconflow'))
      void window.workbench.translationHealth().then(result => { if (result.ok) setTranslation(result.data) })
      void readCodex()
    }, { rootMargin: '140px' })
    if (section.current) observer.observe(section.current)
    return () => observer.disconnect()
  }, [])
  const saved = settings?.profiles.find((item) => item.provider === provider)
  const draft = drafts[provider] ?? { provider, model: saved?.model ?? '', baseUrl: saved?.baseUrl ?? '', apiKey: '', clearApiKey: false }
  const patch = (input: Partial<AssistantSettingsInput>) => { setDrafts((current) => ({ ...current, [provider]: { ...draft, ...input } })); setMessage(''); setError('') }
  const fixedProvider = provider === 'siliconflow'
  const fixedEndpoint = provider === 'siliconflow' || provider === 'openrouter'
  const providerNote = provider === 'siliconflow'
    ? '填写 SiliconFlow API Key。'
    : provider === 'openrouter'
      ? '可选择以 :free 结尾的模型，需 OpenRouter API Key。'
      : '支持 Chat Completions；本机服务可不填密钥。'
  const save = async (test: boolean) => {
    setBusy(true); setMessage(''); setError('')
    try {
      const result = await window.workbench.saveAssistantSettings(draft)
      if (!result.ok) throw new Error(result.error.message)
      useAssistant.setState({ settings: result.data })
      setDrafts((current) => ({ ...current, [provider]: { ...draft, apiKey: '', clearApiKey: false } }))
      if (test) {
        const response = await window.workbench.testAssistant()
        if (!response.ok) throw new Error(`配置已保存。${response.error.message}`)
        setMessage(response.data)
      } else setMessage('已保存并启用')
    } catch (failure) { setError(failure instanceof Error ? failure.message : '配置未能保存。') }
    finally { setBusy(false) }
  }
  return <section ref={section} id="assistant-settings" className="assistant-settings" aria-labelledby="assistant-settings-heading">
    <SettingsHeading icon={Bot} title="小研 AI" id="assistant-settings-heading">
      <p>对话和安排计划可用本机 Codex。下方服务用于快速识别计划和翻译摘要。</p>
    </SettingsHeading>
    <div className="capability-readiness" aria-label="AI 与翻译能力状态">
      <article className={assistantConfigured(settings) ? 'is-ready' : ''}><Sparkles size={18} /><span><strong>计划识别</strong><small>{assistantConfigured(settings) ? `${assistantProviderLabels[settings!.activeProvider]} · 已配置` : '可选，支持快速录入'}</small></span>{assistantConfigured(settings) ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}</article>
      <article className={assistantConfigured(settings) ? 'is-ready' : ''}><FileText size={18} /><span><strong>摘要翻译</strong><small>{assistantConfigured(settings) ? '使用计划识别模型' : '需要配置下方的 AI 服务'}</small></span>{assistantConfigured(settings) ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}</article>
      <article className={translation?.installed && translation.configured ? 'is-ready' : ''}><Languages size={18} /><span><strong>全文翻译</strong><small>{translation?.message ?? '正在检查 PDF2zh 引擎与翻译模型'}</small></span>{translation?.installed && translation.configured ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}</article>
    </div>
    <div className={`codex-cli-card${codex?.installed ? ' is-ready' : ''}`}>
      <span className="codex-cli-icon"><SquareTerminal size={21} /></span>
      <div><h3>Codex CLI</h3><p>{codexError || codex?.message || '正在检查本机安装状态…'}</p></div>
      <Button disabled={codexBusy || codex === null} onClick={async () => {
        setCodexBusy(true); setCodexError('')
        try {
          if (codex?.installed) await readCodex()
          else {
            const result = await window.workbench.installCodexCli()
            if (!result.ok) throw new Error(result.error.message)
            setCodex(result.data)
          }
        } catch (failure) { setCodexError(failure instanceof Error ? failure.message : 'Codex CLI 安装未完成。') }
        finally { setCodexBusy(false) }
      }}>{codexBusy ? <RefreshCw size={15} className="spin-when-busy" /> : codex?.installed ? <RefreshCw size={15} /> : <Download size={15} />}{codexBusy ? '处理中…' : codex?.installed ? '重新检查' : '一键安装'}</Button>
    </div>
    
    {settings?.activeProvider === 'siliconflow' && assistantConfigured(settings) && <Button onClick={async () => { setBusy(true); const result = await window.workbench.reuseAssistantForTranslation(); if (result.ok) { const health = await window.workbench.translationHealth(); if (health.ok) setTranslation(health.data); setMessage('已将当前 SiliconFlow 服务复制到全文翻译配置；后续仍可分别修改模型。') } else setError(result.error.message); setBusy(false) }}><Languages size={15} />复用当前服务到全文翻译</Button>}
    <div className="appearance-card assistant-config">
      <SegmentedControl className="appearance-segments" label="AI 服务类型" value={provider}>
        {assistantProviders.map((value) => <button key={value} disabled={busy} aria-pressed={provider === value} onClick={() => { setProvider(value); setMessage(''); setError('') }}>{assistantProviderLabels[value]}</button>)}
      </SegmentedControl>
      <p className="assistant-note">{providerNote}</p>
      <label>API 地址<input aria-label="AI API 地址" value={draft.baseUrl} readOnly={fixedEndpoint} disabled={!saved || busy} placeholder="https://api.example.com/v1" onChange={(event) => patch({ baseUrl: event.target.value })} /></label>
      <label>模型<input aria-label="AI 模型" value={draft.model} readOnly={fixedProvider} disabled={!saved || busy} placeholder={provider === 'openrouter' ? 'openrouter/free' : '填写模型 ID'} onChange={(event) => patch({ model: event.target.value })} /></label>
      <label>API Key<input aria-label="AI API Key" type="password" autoComplete="off" spellCheck={false} value={draft.apiKey ?? ''} disabled={!saved || busy} placeholder={saved?.hasApiKey ? '已加密保存；留空继续使用' : '填写服务方提供的密钥'} onChange={(event) => patch({ apiKey: event.target.value, clearApiKey: false })} /></label>
      {saved?.hasApiKey && <label className="assistant-clear-key"><input type="checkbox" checked={!!draft.clearApiKey} disabled={busy} onChange={(event) => patch({ clearApiKey: event.target.checked, apiKey: '' })} />清除已保存的密钥</label>}
      <p className="assistant-note">提交时会向所选服务发送计划内容、日期与项目名称。</p>
      <div className="assistant-config-actions"><Button variant="primary" disabled={!saved || busy} onClick={() => void save(false)}><Check size={15} />保存并启用</Button><Button disabled={!saved || busy} onClick={() => void save(true)}><PlugZap size={15} />{busy ? '处理中…' : '保存并测试连接'}</Button></div>
      <div role="status" className={error ? 'field-error' : 'assistant-note'}>{error || message || `当前启用：${settings ? assistantProviderLabels[settings.activeProvider] : 'SiliconFlow'}`}</div>
    </div>
  </section>
}
