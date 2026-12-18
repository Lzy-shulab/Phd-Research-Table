import { useEffect, useState } from 'react'
import { Cloud, RefreshCw } from 'lucide-react'
import { SettingsHeading } from './SettingsHeading'
import { Button } from '../ui/button'
import { emptySyncStatus, kindLabels, type SyncStatus } from '../../../shared/cloud-sync'
import type { Result } from '../../../shared/types'
import { Version } from '../../../mobile/ui'
import { useWorkbench } from '../../stores/workbench'

export function CloudSyncSettings() {
  const projects = useWorkbench((state) => state.projects)
  const records = Object.fromEntries(projects.map((project) => [`project:${project.id}`, project]))
  const [status, setStatus] = useState<SyncStatus>({ ...emptySyncStatus }),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState('')
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const accept = (result: Result<SyncStatus>) => {
    if (!result.ok) throw new Error(result.error.message)
    setStatus(result.data)
  }
  const act = async (request: () => Promise<Result<SyncStatus>>) => {
    setBusy(true)
    setError('')
    try {
      accept(await request())
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void window.workbench
      .cloudSyncStatus()
      .then(accept)
      .catch((failure) => setError(String(failure)))
    return window.workbench.onCloudSyncChanged(setStatus)
  }, [])
  return (
    <section
      className="appearance-section cloud-sync-settings"
      id="cloud-sync-settings"
      aria-labelledby="cloud-sync-heading"
    >
      <SettingsHeading icon={Cloud} title="手机同步" id="cloud-sync-heading">
        <p>
          日程、英语学习、打卡、出差请假、科研津贴和投稿进度双向同步。手机点「更新」收发修改。家教收支仅存于手机。
        </p>
      </SettingsHeading>
      <div className="appearance-card cloud-sync-card">
        {status.email ? (
          <div className="cloud-sync-account">
            <div>
              <strong>{status.email}</strong>
              <p>
                {status.busy
                  ? '正在同步…'
                  : status.lastSyncedAt
                    ? `上次同步 ${new Date(status.lastSyncedAt).toLocaleString('zh-CN')}`
                    : '等待首次同步'}
                {status.pending > 0 ? ` · ${status.pending} 条待上传` : ''}
              </p>
              {status.research && (
                <p>
                  已同步科研津贴 {status.research.stipends} 笔 · 论文投稿{' '}
                  {status.research.submissions} 篇
                </p>
              )}
            </div>
            <label>
              <input
                type="checkbox"
                checked={status.enabled}
                disabled={busy}
                onChange={(e) =>
                  void act(() => window.workbench.cloudSyncEnabled(e.target.checked))
                }
              />
              电脑自动同步
            </label>
            <Button
              disabled={busy || status.busy || !status.enabled}
              onClick={() => void act(() => window.workbench.cloudSyncNow())}
            >
              <RefreshCw size={16} />
              立即同步
            </Button>
            <Button
              disabled={busy || status.busy}
              onClick={() => void act(() => window.workbench.cloudSyncLogout())}
            >
              退出登录
            </Button>
          </div>
        ) : (
          <form
            className="cloud-sync-login"
            onSubmit={(e) => {
              e.preventDefault()
              void act(async () => {
                const result = await window.workbench.cloudSyncLogin({
                  email: email.trim(),
                  password
                })
                if (result.ok) setPassword('')
                return result
              })
            }}
          >
            <label>
              同步账号邮箱
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              密码
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? '正在登录…' : '登录并同步'}
            </Button>
          </form>
        )}
        {status.email && (
          <label className="cloud-chat-permission">
            <input
              type="checkbox"
              checked={status.mobileChatEnabled !== false}
              disabled={busy || !status.enabled}
              onChange={(e) => void act(() => window.workbench.mobileChatEnabled(e.target.checked))}
            />
            <span>
              允许手机上的小研使用本机 Codex
              <small>
                开启自动同步后，用同一账号登录手机，连点小研三下即可对话。手机对话使用电脑的 Codex
                额度，不能修改工作台记录。
              </small>
            </span>
          </label>
        )}
        {(error || status.error) && (
          <p className="field-error" role="alert">
            {error || status.error}
          </p>
        )}
        {status.conflicts.map((item) => (
          <div className="cloud-sync-conflict" key={item.key}>
            <strong>
              {kindLabels[item.kind]}：{item.label}
            </strong>
            <p>{item.reason ?? '手机和电脑修改了同一内容，请选择保留的版本。'}</p>
            <details>
              <summary>查看两个版本</summary>
              <div className="cloud-sync-versions">
                <div>
                  本机
                  <Version value={item.local} other={item.remote.payload} records={records} />
                </div>
                <div>
                  云端
                  <Version value={item.remote.payload} other={item.local} records={records} />
                </div>
              </div>
            </details>
            <Button
              disabled={busy || status.busy}
              onClick={() => void act(() => window.workbench.cloudSyncResolve(item.key, 'local'))}
            >
              保留本机
            </Button>
            <Button
              disabled={busy || status.busy}
              onClick={() => void act(() => window.workbench.cloudSyncResolve(item.key, 'remote'))}
            >
              使用云端
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}
