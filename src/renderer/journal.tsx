import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Clipboard,
  Globe2,
  LoaderCircle,
  Plus,
  RotateCw,
  Sparkles,
  Trash2
} from 'lucide-react'
import { editorialManagerPrUrl, taylorDashboardUrl } from '../domain/submission-sync'
import { sameJournalPaper } from '../domain/journal-reading'
import type {
  JournalCommand,
  JournalPageState,
  JournalPaper,
  JournalReaderInfo,
  JournalReading,
  JournalReply
} from '../shared/journal-reader'
import './styles/journal-reader.css'

declare global {
  interface Window {
    journal: {
      send: (command: JournalCommand) => Promise<JournalReply>
      onPage: (receive: (page: JournalPageState) => void) => () => void
    }
  }
}

export function Review({
  info,
  reading,
  back
}: {
  info: JournalReaderInfo
  reading: JournalReading
  back: () => void
}) {
  const match = info.target
    ? reading.papers.findIndex((item) => sameJournalPaper(item, info.target!))
    : -1
  const [which, select] = useState(match >= 0 ? match : reading.papers.length === 1 ? 0 : -1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const makePaper = (paper: JournalPaper) => ({
    ...paper,
    title: info.target?.title || paper.title,
    journal: info.target?.journal || paper.journal,
    manuscriptId: info.target?.manuscriptId || paper.manuscriptId,
    revisionDueDate: info.target?.revisionDueDate || paper.revisionDueDate,
    stages: paper.stages.map((row, index) => ({ ...row, sourceIndex: index }))
  })
  const [drafts, setDrafts] = useState(() => reading.papers.map(makePaper))
  const paper = drafts[which]
  const original = reading.papers[which]
  const mismatch = !!(
    info.target &&
    original &&
    info.target.manuscriptId &&
    original.manuscriptId &&
    info.target.manuscriptId.toLowerCase() !== original.manuscriptId.toLowerCase()
  )
  const checkIdentity =
    info.target &&
    original &&
    !mismatch &&
    (original.title || original.journal) &&
    !sameJournalPaper(info.target, original)
  const missing = paper?.stages.filter((row) => !row.occurredOn).length ?? 0
  const patch = (changes: Partial<ReturnType<typeof makePaper>>) => {
    setDrafts((items) => items.map((item, i) => (i === which ? { ...item, ...changes } : item)))
    setError('')
  }
  const move = (index: number, to: number) => {
    const stages = paper!.stages.slice()
    const [row] = stages.splice(index, 1)
    stages.splice(to, 0, row!)
    patch({ stages })
  }
  const save = async () => {
    if (!paper || busy || mismatch) return
    setBusy(true)
    setError('')
    const ordered = [...paper.stages].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
    try {
      const result = await window.journal.send({
        action: 'save',
        paper: { ...paper, stages: ordered.map(({ name, occurredOn }) => ({ name, occurredOn })) },
        sourceIndex: which,
        rowOrder: ordered.map((row) => row.sourceIndex)
      })
      if (result.error) setError(result.error)
    } catch {
      setError('稿件未保存，请重新核对。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="verify"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <header>
        <button type="button" className="plain" onClick={back} disabled={busy}>
          <ArrowLeft size={17} />
          返回
        </button>
        <h1>核对投稿信息</h1>
        <span>{reading.source}</span>
      </header>
      <div className="reading-content">
        {reading.notice && (
          <p role="status" className="notice">
            {reading.notice}
          </p>
        )}
        {reading.papers.length > 1 && (
          <label className="choose-paper">
            本页有 {reading.papers.length} 篇稿件，选择要导入的一篇
            <select
              value={which}
              required
              onChange={(e) => {
                select(Number(e.target.value))
                setError('')
              }}
            >
              <option value={-1}>选择稿件</option>
              {reading.papers.map((item, i) => (
                <option key={i} value={i}>
                  {[item.manuscriptId, item.title, item.journal].filter(Boolean).join(' · ') ||
                    '第 ' + (i + 1) + ' 篇'}
                </option>
              ))}
            </select>
          </label>
        )}
        {mismatch && (
          <p role="alert">
            网页稿号 {original?.manuscriptId} 与原记录 {info.target?.manuscriptId}{' '}
            不同，请选择对应稿件或返回详情页。
          </p>
        )}
        {checkIdentity && (
          <div className="notice" key={which}>
            <p>网页上的题名或期刊与原记录有出入，请核对后再合并。</p>
            <strong>
              {[original.title, original.journal, original.manuscriptId]
                .filter(Boolean)
                .join(' · ')}
            </strong>
            <label className="identity-check">
              <input type="checkbox" required />
              确认与下方记录是同一篇稿件
            </label>
          </div>
        )}
        {paper && !mismatch && (
          <div className="review-layout">
            <section className="metadata">
              <h2>稿件信息</h2>
              <label>
                论文标题
                <textarea
                  rows={4}
                  required
                  maxLength={1000}
                  value={paper.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </label>
              <label>
                期刊或会议
                <input
                  value={paper.journal}
                  required
                  maxLength={500}
                  onChange={(e) => patch({ journal: e.target.value })}
                />
              </label>
              <label>
                稿件编号
                <input
                  value={paper.manuscriptId}
                  maxLength={200}
                  onChange={(e) => patch({ manuscriptId: e.target.value })}
                />
              </label>
              <label>
                返修截止日
                <input
                  value={paper.revisionDueDate ?? ''}
                  type="date"
                  onChange={(e) => patch({ revisionDueDate: e.target.value || null })}
                />
              </label>
              {info.target && <p>原有 {info.existing} 条进度。保存时补入新进度，保留手动更正。</p>}
            </section>
            <section className="review-history">
              <div className="history-title">
                <h2>
                  网页进度 <span>{paper.stages.length} 条</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    patch({
                      stages: [...paper.stages, { name: '', occurredOn: '', sourceIndex: -1 }]
                    })
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLInputElement>('.reading-row:last-child input')
                        ?.focus()
                    )
                  }}
                >
                  <Plus size={15} />
                  补一条
                </button>
              </div>
              <p>
                {missing
                  ? missing + ' 条进度没有明确日期，请根据官网补全。'
                  : '按日期保存，同日进度可用箭头调整顺序。'}
              </p>
              {!paper.stages.length && (
                <p role="alert">没有识别到历史进度。可返回官网展开历史，或手动补充。</p>
              )}
              <ol>
                {paper.stages.map((row, i) => (
                  <li className="reading-row" key={i}>
                    <span>{i + 1}</span>
                    <input
                      required
                      maxLength={160}
                      aria-label={'进度 ' + (i + 1) + ' 名称'}
                      value={row.name}
                      onChange={(e) =>
                        patch({
                          stages: paper.stages.map((s, j) =>
                            i === j ? { ...s, name: e.target.value } : s
                          )
                        })
                      }
                    />
                    <input
                      type="date"
                      required
                      data-missing={!row.occurredOn}
                      aria-label={'进度 ' + (i + 1) + ' 日期'}
                      value={row.occurredOn}
                      onChange={(e) =>
                        patch({
                          stages: paper.stages.map((s, j) =>
                            i === j ? { ...s, occurredOn: e.target.value } : s
                          )
                        })
                      }
                    />
                    <div className="order">
                      <button
                        type="button"
                        className="plain"
                        disabled={!i}
                        aria-label={'上移进度 ' + (i + 1)}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        className="plain"
                        disabled={i === paper.stages.length - 1}
                        aria-label={'下移进度 ' + (i + 1)}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        className="plain remove"
                        aria-label={'移除进度 ' + (i + 1)}
                        onClick={() => patch({ stages: paper.stages.filter((_, j) => i !== j) })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
      <footer>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p>
            {info.mobile ? '保存后，完整投稿进度会同步回手机。' : '保存后，可在投稿详情继续跟进。'}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void window.journal.send({ action: 'cancel' })}
        >
          取消
        </button>
        <button
          className="primary"
          type="submit"
          disabled={!paper?.stages.length || busy || mismatch}
        >
          {busy
            ? '正在保存…'
            : info.mobile
              ? '保存并传回手机'
              : info.target
                ? '合并进度'
                : '保存投稿'}
        </button>
      </footer>
    </form>
  )
}

export function JournalReader() {
  const [info, setInfo] = useState<JournalReaderInfo>()
  const [location, setLocation] = useState('')
  const [site, setSite] = useState<JournalPageState | null>(null)
  const [paste, setPaste] = useState(false)
  const [inBrowser, setInBrowser] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState('')
  const [reading, setReading] = useState<JournalReading>()
  const addr = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const off = window.journal.onPage((page) => {
      setSite(page)
      if (document.activeElement !== addr.current) setLocation(page.url)
    })
    void window.journal.send({ action: 'init' }).then((reply) => {
      if (!reply.info) {
        setAlert(reply.error || '未能打开识别工具。')
        return
      }
      setInfo(reply.info)
      if (reply.info.url) {
        setInBrowser(true)
        setLocation(reply.info.url)
        void window.journal.send({ action: 'visit', url: reply.info.url })
      }
    })
    return off
  }, [])
  const send = async (command: JournalCommand) => {
    if (busy) return
    setAlert('')
    setBusy(true)
    try {
      const response = await window.journal.send(command)
      if (response.error) setAlert(response.error)
      else if (command.action === 'visit') setInBrowser(true)
      if (response.reading) setReading(response.reading)
    } catch {
      setAlert('网页未能读取，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }
  const go = (url: string) => {
    addr.current?.blur()
    void send({ action: 'visit', url: url.trim() })
  }
  if (!info)
    return (
      <main className="welcome">
        <p>{alert || '正在准备识别窗口…'}</p>
      </main>
    )
  if (reading)
    return (
      <Review
        info={info}
        reading={reading}
        back={() => {
          setReading(undefined)
          if (inBrowser) void send({ action: 'show' })
        }}
      />
    )
  const identify = (
    <button
      type="button"
      className="primary"
      disabled={busy || (paste ? !text.trim() : !!site?.loading)}
      onClick={() => void send(paste ? { action: 'paste', text } : { action: 'read' })}
    >
      {busy ? <LoaderCircle className="spinner" size={17} /> : <Sparkles size={17} />}
      {busy ? '正在识别…' : 'AI 识别整页'}
    </button>
  )
  if (site && inBrowser)
    return (
      <main className="reader-bar">
        <form
          className="bar"
          onSubmit={(e) => {
            e.preventDefault()
            go(location)
          }}
        >
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void send({ action: 'hide' })
              setInBrowser(false)
              setPaste(true)
            }}
          >
            <Clipboard size={16} />
            粘贴全文
          </button>
          <button
            type="button"
            className="plain"
            aria-label="后退"
            disabled={!site.canGoBack || busy}
            onClick={() => void send({ action: 'back' })}
          >
            <ArrowLeft size={19} />
          </button>
          <button
            type="button"
            className="plain"
            aria-label="刷新页面"
            disabled={busy}
            onClick={() => void send({ action: 'reload' })}
          >
            <RotateCw size={17} />
          </button>
          <input
            type="url"
            aria-label="期刊网址"
            ref={addr}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
          />
          <button type="submit" disabled={busy}>
            打开
          </button>
          {identify}
        </form>
        <div className="bar-status">
          <p role={alert || site.error ? 'alert' : 'status'}>
            {alert ||
              site.error ||
              (busy
                ? '正在读取网页全文和历史进度…'
                : site.loading
                  ? '正在加载期刊页面…'
                  : '展开全部历史后点「AI 识别整页」，将网页文字交给右侧模型。')}
          </p>
          <span title={info.engine}>
            {info.mobile ? '来自手机 · ' : ''}
            {info.engine}
          </span>
        </div>
      </main>
    )
  return (
    <main className="welcome">
      <div className="intro">
        <div className="intro-symbol">
          <Sparkles size={24} />
        </div>
        <h1>{info.mobile ? '手机请求识别投稿' : '从期刊网页识别投稿'}</h1>
        <p>
          {info.target ? info.target.title : '读取标题、期刊、稿号、返修截止日和每一条投稿进度。'}
        </p>
        <div className="source-choice" role="group" aria-label="识别来源">
          <button
            aria-pressed={!paste}
            onClick={() => {
              setPaste(false)
              setAlert('')
            }}
          >
            <Globe2 size={16} />
            期刊网站
          </button>
          <button
            aria-pressed={paste}
            onClick={() => {
              setPaste(true)
              setAlert('')
            }}
          >
            <Clipboard size={16} />
            粘贴全文
          </button>
        </div>
        {paste ? (
          <div className="pasted">
            <label>
              期刊网页正文
              <textarea
                value={text}
                rows={8}
                placeholder="复制稿件详情和完整投稿历史，粘贴到这里"
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {identify}
          </div>
        ) : (
          <>
            <form
              className="visit"
              onSubmit={(e) => {
                e.preventDefault()
                go(location)
              }}
            >
              <label>
                投稿系统或稿件详情页
                <input
                  type="url"
                  aria-label="期刊网址"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                  placeholder="粘贴 https:// 开头的期刊网址"
                />
              </label>
              <button type="submit" disabled={busy} className="primary">
                打开网页
                <ChevronRight size={16} />
              </button>
            </form>
            <div className="shortcuts">
              <button disabled={busy} onClick={() => go(taylorDashboardUrl)}>
                Taylor &amp; Francis
              </button>
              <button disabled={busy} onClick={() => go(editorialManagerPrUrl)}>
                Pattern Recognition
              </button>
            </div>
          </>
        )}
        {alert && <p role="alert">{alert}</p>}
        <p className="note">
          识别时会把网页文字交给 {info.engine}。登录请在官网完成，核对结果后再保存。
          {info.mobile ? '手机会自动收到投稿进度。' : ''}
        </p>
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<JournalReader />)
