import type { SyncPayloads } from '../shared/cloud-sync'
import { Cpu, Gauge } from '@phosphor-icons/react'
import { Empty, ErrorMessage, number, stamp } from './ui'

export function ResourcePage({
  gpu,
  codex,
  showCodex,
  setCodex
}: {
  gpu?: SyncPayloads['gpu']
  codex?: SyncPayloads['codex']
  showCodex: boolean
  setCodex: (active: boolean) => void
}) {
  return (
    <>
      <div className="segments two allowance-switch" role="group" aria-label="资源类型">
        <button aria-pressed={!showCodex} onClick={() => setCodex(false)}>
          <Cpu size={20} />
          GPU
        </button>
        <button aria-pressed={showCodex} onClick={() => setCodex(true)}>
          <Gauge size={20} />
          Codex
        </button>
      </div>
      <div hidden={showCodex} className="split-pane" data-direction="previous">
        <GpuPage data={gpu} />
      </div>
      <div hidden={!showCodex} className="split-pane" data-direction="next">
        <CodexPage data={codex} />
      </div>
    </>
  )
}

export function GpuPage({ data }: { data?: SyncPayloads['gpu'] }) {
  if (!data)
    return (
      <Empty title="等待电脑上传 GPU 状态">
        在电脑端登录 GPU 看板并开启手机同步，监控结果就会出现在这里。
      </Empty>
    )
  return (
    <>
      <div className="monitor-meta">
        <span>电脑采集于 {stamp(data.updatedAt)}</span>
        <span>{data.total} 张 GPU</span>
      </div>
      <ErrorMessage error={data.error ?? ''} />
      <div className="gpu-summary">
        <span className="idle">
          <strong>{data.idle}</strong>
          <span>空闲</span>
        </span>
        <span className="busy">
          <strong>{data.busy}</strong>
          <span>使用中</span>
        </span>
        <span>
          <strong>{data.unknown}</strong>
          <span>未知</span>
        </span>
      </div>
      {data.servers.map((server) => (
        <section className="gpu-server" key={server.id}>
          <div className="section-title">
            <h2>{server.name}</h2>
            <span className={server.fresh ? '' : 'text-warning'}>
              {server.fresh ? '已采集' : '采集已过期'}
            </span>
          </div>
          {server.warning && <p className="notice-message">{server.warning}</p>}
          {server.devices.map((device) => (
            <article className="gpu-device" key={device.id}>
              <header>
                <div>
                  <span className="device-index">GPU {device.index}</span>
                  <h3>{device.name}</h3>
                </div>
                <span className={`state-label ${server.fresh ? device.state : 'unknown'}`}>
                  {!server.fresh
                    ? '未知'
                    : device.state === 'idle'
                      ? '空闲'
                      : device.state === 'busy'
                        ? '使用中'
                        : '未知'}
                </span>
              </header>
              <div className="meter-label">
                <span>GPU 利用率</span>
                <strong>{number(device.utilization, '%')}</strong>
              </div>
              <progress
                max={100}
                value={device.utilization ?? 0}
                aria-label={`GPU ${device.index} 利用率`}
              />
              <div className="meter-label">
                <span>显存</span>
                <strong>
                  {device.memoryUsedMb === null || device.memoryTotalMb === null
                    ? '—'
                    : `${(device.memoryUsedMb / 1024).toFixed(1)} / ${(device.memoryTotalMb / 1024).toFixed(1)} GB`}
                </strong>
              </div>
              <progress
                className="memory-meter"
                max={device.memoryTotalMb || 1}
                value={device.memoryUsedMb ?? 0}
                aria-label={`GPU ${device.index} 显存使用`}
              />
              <footer>
                <span>{device.owners.length ? device.owners.join('、') : '未登记使用人'}</span>
                <span>{device.workloads} 个计算进程</span>
              </footer>
            </article>
          ))}
        </section>
      ))}
      <p className="source-note">电脑离线时显示最近一次结果。点「更新」读取云端最新记录。</p>
    </>
  )
}
export function CodexPage({ data }: { data?: SyncPayloads['codex'] }) {
  if (!data)
    return (
      <Empty title="等待电脑上传额度">
        在电脑端登录 Codex 并开启手机同步，即可查看剩余额度和重置时间。
      </Empty>
    )
  return (
    <>
      <p className="monitor-meta">电脑采集于 {stamp(data.updatedAt)}</p>
      <ErrorMessage error={data.error ?? ''} />
      <div className="quota-list">
        {data.windows.map((window, index) => (
          <section className="quota-window" key={`${window.label}-${index}`}>
            <div className="section-title">
              <h2>{window.label}</h2>
              <span>剩余额度</span>
            </div>
            <strong className="quota-value">
              {number(window.remainingPercent)}
              <small>{window.remainingPercent === null ? '' : '%'}</small>
            </strong>
            <progress
              max={100}
              value={window.remainingPercent ?? 0}
              aria-label={`${window.label}剩余额度`}
            />
            <p>{window.resetsAt ? `${stamp(window.resetsAt)} 重置` : '重置时间未知'}</p>
          </section>
        ))}
      </div>
      <div className="reset-credits">
        <span>完整重置可用次数</span>
        <strong>{number(data.availableResetCredits)}</strong>
      </div>
      {data.resetExpirations && data.resetExpirations.length > 0 && (
        <details className="reset-details">
          <summary>查看重置次数到期时间</summary>
          <ul>
            {data.resetExpirations.map((time, index) => (
              <li key={index}>
                <span>第 {index + 1} 次</span>
                <time>{time ? stamp(time) : '到期时间未知'}</time>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="source-note">额度来自电脑当前登录的 Codex 账号。电脑离线时保留最近一次结果。</p>
    </>
  )
}
