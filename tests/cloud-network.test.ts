import { afterEach, describe, expect, it, vi } from 'vitest'
import { cloudFetch, withConnectionDeadline } from '../src/sync/request'
import { nativeCloudFetch, mobileConnectionError } from '../src/mobile/network'
import { createSyncClient, syncError } from '../src/sync/client'
import { CapacitorHttp } from '@capacitor/core'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('cloud connection compatibility', () => {
  it('sends the request without relying on AbortSignal.timeout', async () => {
    const unavailable = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => { throw new TypeError('AbortSignal.timeout is not a function') })
    const fetch = vi.fn(async () => new Response('{"ready":true}', { headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetch)
    expect(await (await cloudFetch('https://example.test')).json()).toEqual({ ready: true })
    expect(fetch).toHaveBeenCalledOnce()
    expect(unavailable).not.toHaveBeenCalled()
  })
  it('ends stalled requests and cleans up the timer when the caller cancels', async () => {
    vi.useFakeTimers()
    const pending = withConnectionDeadline(() => new Promise<never>(() => {}), undefined, 100)
    const result = expect(pending).rejects.toThrow('连接云端超时')
    await vi.advanceTimersByTimeAsync(100); await result
    const controller = new AbortController()
    const cancelled = withConnectionDeadline(() => new Promise<never>(() => {}), controller.signal)
    const cancellation = expect(cancelled).rejects.toThrow('已取消')
    controller.abort(); await cancellation
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('Android native cloud transport', () => {
  it('preserves POST credentials and parses native JSON responses for Supabase', async () => {
    const request = vi.fn<typeof CapacitorHttp.request>(async () => ({ status: 200, data: { access_token: 'test-only-token' }, headers: { 'content-type': 'application/json' }, url: 'https://example.test/auth/v1/token?grant_type=password' }))
    const fetch = nativeCloudFetch(request)
    const response = await fetch('https://example.test/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: 'test-public-key', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'test@example.test', password: 'test-only-password' })
    })
    expect(request.mock.calls[0]?.[0]).toMatchObject({ method: 'POST', headers: { apikey: 'test-public-key', 'content-type': 'application/json' }, data: '{"email":"test@example.test","password":"test-only-password"}', connectTimeout: 25000, readTimeout: 25000 })
    expect(await response.json()).toEqual({ access_token: 'test-only-token' })
  })
  it('preserves filters, auth headers, HTTP errors and empty responses', async () => {
    const request = vi.fn<typeof CapacitorHttp.request>(async () => ({ status: 401, data: { message: 'denied' }, headers: { 'content-type': 'application/json' }, url: 'https://example.test' }))
    const response = await nativeCloudFetch(request)('https://example.test/rest/v1/records?kind=eq.task&record_id=gt.', { headers: { Authorization: 'Bearer test-only-token' } })
    expect(request.mock.calls[0]?.[0]).toMatchObject({ method: 'GET', url: 'https://example.test/rest/v1/records?kind=eq.task&record_id=gt.', headers: { authorization: 'Bearer test-only-token' } })
    expect(response.status).toBe(401); expect(await response.json()).toEqual({ message: 'denied' })
    const empty = await nativeCloudFetch(async () => ({ status: 204, data: '', headers: {}, url: 'https://example.test' }))('https://example.test')
    expect(empty.status).toBe(204); expect(await empty.text()).toBe('')
  })
  it('shows bad credentials separately from network errors in the real auth client', async () => {
    const client = createSyncClient({ getItem: () => null, setItem: () => {}, removeItem: () => {} }, nativeCloudFetch(async () => ({
      status: 400, data: { error: 'invalid_grant', error_description: 'Invalid login credentials' }, headers: { 'content-type': 'application/json' }, url: 'https://example.test'
    })))
    try {
      const { error } = await client.auth.signInWithPassword({ email: 'test@example.test', password: 'test-only-password' })
      expect(syncError(error)).toContain('邮箱或密码不正确')
    } finally { client.auth.stopAutoRefresh() }
  })
  it('keeps DNS, timeout and certificate failures actionable', async () => {
    const error = { code: 'UnknownHostException', message: 'Unable to resolve host' }
    await expect(nativeCloudFetch(async () => { throw error })('https://example.test')).rejects.toThrow('无法解析云端地址')
    expect(syncError(mobileConnectionError({ code: 'SSLHandshakeException' }))).toContain('证书')
    expect(syncError(mobileConnectionError({ code: 'SocketTimeoutException' }))).toContain('超时')
    expect(syncError(mobileConnectionError({ code: 'ConnectException' }))).toContain('联网权限')
  })
})
