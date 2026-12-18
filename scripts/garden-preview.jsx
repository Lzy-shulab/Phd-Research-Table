import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Orbit, Sun, Moon, Layers3, X, RotateCcw, NotebookPen } from 'lucide-react'
import { localDay } from '../src/shared/arxiv'
import { CompactCompanion } from '../src/interface/CompactCompanion'
import { CompanionChat } from '../src/interface/use-companion-chat'
import { ResearchSky } from '../src/interface/ResearchSky'
import { FocusDeck } from '../src/interface/FocusDeck'
import { HaloGauge } from '../src/interface/HaloGauge'
import '../src/interface/control-light'
import '../src/interface/garden.css'
import './garden-preview.css'

const today = localDay(new Date())
const samples = [
  ['论文写作', 'amber', '修改论文方法部分', '补充网络结构和损失函数的定义。', '09:30', '10:45'],
  [
    '遥感影像研究',
    'blue',
    '补充跨区域泛化实验',
    '保持训练参数不变，用不同区域的影像复现实验，记录边缘区域的重建误差。',
    '13:30',
    '15:10'
  ],
  [
    '文献阅读',
    'violet',
    '阅读光谱重建方向的新论文',
    '对照研究问题、评价方法和关键结论。',
    '16:00',
    '16:40'
  ],
  [
    '博士论文',
    'sage',
    '整理研究笔记与待验证的问题',
    '把今天观察到的异常标在下一轮实验计划里。',
    '19:15',
    '20:30'
  ]
]
const projects = samples.map(([name, colorKey], id) => ({ id, name, colorKey }))
const initial = samples.map(([, , title, description, startTime, endTime], id) => ({
  id,
  title,
  description,
  startTime,
  endTime,
  projectId: id,
  priority: id === 1 ? 'high' : 'medium',
  status: 'planned',
  scheduledDate: today,
  checklist: []
}))
const groups = [
  ['今日计划', 'today', 'phone'],
  ['小研 AI', 'sky', 'phone-sky'],
  ['专注卡', 'ticket', 'phone-ticket'],
  ['研究报表与打卡', 'reports', 'phone-time']
]
const inspiration = [
  ['纸质票卡', 'AOSiUGIqA9v'],
  ['头像轨道', 'AEiPgGkvL6x'],
  ['玻璃花园', '4OvOyyy6iTY'],
  ['点阵报表', 'EExXwf8YZ5'],
  ['控件流光', '2Z4lBZXnYp4']
]
function Modal({ label, close, children }) {
  return (
    <dialog
      aria-label={label}
      ref={(node) => {
        if (node && !node.open) node.showModal()
      }}
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <button className="circle dismiss" aria-label="关闭" onClick={close}>
        <X size={18} />
      </button>
      {children}
    </dialog>
  )
}
function Preview() {
  const [night, setNight] = useState(false)
  const [tickets, setTickets] = useState(false)
  const [records, setRecords] = useState(initial)
  const [detail, setDetail] = useState(null)
  const [text, setText] = useState('')
  const [pos, setPos] = useState(0)
  const [zoom, setZoom] = useState(null)
  const input = useRef(null)
  const done = records.filter((row) => row.status === 'completed').length
  const section = groups[pos]
  function toggle() {
    document.documentElement.dataset.theme = night ? 'light' : 'dark'
    setNight(!night)
  }
  function seed(value) {
    setText(value)
    input.current.focus({ preventScroll: true })
  }
  return (
    <>
      <header className="mast frame">
        <h1>
          <Orbit size={24} /> PhD 科研工作台
        </h1>
        <span className="edition">Windows 0.12.0&#12288;/&#12288;Android 0.8.0</span>
        <button onClick={toggle} className="mode">
          {night ? <Sun size={16} /> : <Moon size={16} />}
          {night ? '日间' : '夜间'}
        </button>
      </header>
      <main>
        <section className="stage" aria-label="交互体验">
          <div className="switch" role="group" aria-label="试用功能">
            <button aria-pressed={!tickets} onClick={() => setTickets(false)}>
              <Orbit size={16} />
              小研 AI
            </button>
            <button aria-pressed={tickets} onClick={() => setTickets(true)}>
              <Layers3 size={16} />
              专注卡
            </button>
          </div>
          {!tickets ? (
            <div className="demo-sky">
              <CompanionChat.Provider value={() => input.current.focus()}>
                <ResearchSky onSeed={text ? undefined : seed}>
                  <CompactCompanion />
                </ResearchSky>
              </CompanionChat.Provider>
              <h2>今天想研究什么？</h2>
              <div className="draft">
                <NotebookPen size={19} />
                <textarea
                  rows={2}
                  ref={input}
                  aria-label="试写给小研的提问"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="点轨道图标，试写提问…"
                />
                <button
                  className="circle"
                  aria-label="清空草稿"
                  title="清空草稿"
                  disabled={!text}
                  onClick={() => seed('')}
                >
                  <RotateCcw size={16} />
                </button>
              </div>
              <p className="hint">
                连点三下小研进入输入框。<span>预览只保留草稿，不发送消息。</span>
              </p>
            </div>
          ) : (
            <div className="demo-paper">
              <div className="progress">
                <HaloGauge
                  value={(done * 100) / records.length}
                  label={(done * 100) / records.length + '%'}
                  check
                />
                <span role="status">
                  今日完成 <b>{done}</b> / {records.length}
                </span>
              </div>
              <FocusDeck
                tasks={records}
                projects={projects}
                day={today}
                inspect={setDetail}
                complete={async (task) =>
                  setRecords((current) =>
                    current.map((t) =>
                      t.id === task.id
                        ? { ...t, status: t.status === 'completed' ? 'planned' : 'completed' }
                        : t
                    )
                  )
                }
              />
              <p className="hint">
                横滑、点击侧卡或用方向键翻页。<span>进度仅在本页有效。</span>
              </p>
            </div>
          )}
        </section>
        <section className="frame images" aria-label="桌面和手机界面">
          <div className="caption">
            <h2>工作台与科研便签</h2>
            <nav aria-label="查看实机界面">
              {groups.map(([name], index) => (
                <button key={name} onClick={() => setPos(index)} aria-pressed={index === pos}>
                  {name}
                </button>
              ))}
            </nav>
          </div>
          <div className="gallery">
            {section.slice(1).map((key, i) => {
              const alt =
                (i ? '手机' : '桌面') + (pos === 3 ? (i ? '打卡' : '研究报表') : section[0])
              const src = window.gardenImages[key][Number(night)]
              return (
                <button
                  className="display"
                  key={key}
                  aria-label={'放大' + alt}
                  onClick={() => setZoom({ src, alt })}
                >
                  <img src={src} alt={alt} />
                </button>
              )
            })}
          </div>
          <p className="hint">画面取自示例工作区。点击放大，按 Esc 退出。</p>
        </section>
      </main>
      <footer className="frame">
        设计参考{' '}
        {inspiration.map(([label, code]) => (
          <a key={code} href={'https://xhslink.com/o/' + code} target="_blank" rel="noreferrer">
            {label}
          </a>
        ))}
      </footer>
      {zoom && (
        <Modal label={zoom.alt} close={() => setZoom(null)}>
          <img className="zoom" src={zoom.src} alt={zoom.alt} onClick={() => setZoom(null)} />
        </Modal>
      )}
      {detail && (
        <Modal label="示例任务详情" close={() => setDetail(null)}>
          <div className="sample">
            <p>
              {projects[detail.id].name}&#12288;{detail.startTime} – {detail.endTime}
            </p>
            <h2>{detail.title}</h2>
            <p>{detail.description}</p>
            <button className="mode" onClick={() => setDetail(null)}>
              返回专注卡
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Preview />)
