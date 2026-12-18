import { describe, expect, it, vi } from 'vitest'
import { springerSubmissionUrl } from '../src/domain/submission-sync'
import { parseSpringerStatus, querySpringerStatus } from '../src/main/submissions/springer'

const id = '11111111-2222-4333-8444-555555555555'
const url = `https://submission.springernature.com/submission-details/${id}`
const html = (status = 'With editor', date = '2026-11-13') => `<html><body>
  <span data-test="current-status-headline">Current status</span>
  <time datetime="${date}" data-test=current-status-last-update-date>13 November 2026</time>
  <h1 data-current-step-description>You have an editor assessing your submission</h1>
  <ol><li data-test="progress-bar-item">Submission received <span class="u-visually-hidden">done</span></li>
  <li aria-current="step" data-test="progress-bar-item"><p>${status}<span class="u-visually-hidden">- in progress</span></p></li></ol>
  <dl><dt>Title</dt><dd>Research &amp; evidence</dd><dt>Journal</dt><dd>Test journal</dd><dt>Submission ID</dt><dd>${id}</dd></dl>
  <dialog>Submission status history <p>Accepted</p></dialog></body></html>`
const emailPage = '<form id="form-email-submit" method="POST" action="/gateway"><input type="hidden" name="_csrf" value="email-token"><input name="user_id"></form>'
const passwordPage = '<form id="form-password-submit" method="POST" action="/gateway/password"><input type="hidden" name="_csrf" value="password-token"><input name="passwd" type="password"></form>'
const auth = 'https://idp-personal-authenticator.springernature.com'

describe('Springer Nature submission sync', () => {
  it('keeps a stable details URL and discards one-time login parameters', () => {
    expect(springerSubmissionUrl(`${auth}/gateway?state=expired&target_redirect_uri=${encodeURIComponent(url)}`)).toBe(url)
    expect(springerSubmissionUrl(url + '?tracking=1')).toBe(url)
    expect(springerSubmissionUrl('https://example.com/submission-details/' + id)).toBeNull()
  })
  it('reads the current step and website date, excluding hidden history and accessibility suffixes', () => {
    expect(parseSpringerStatus(html(), id)).toMatchObject({ status: 'With editor', statusDate: '2026-11-13', title: 'Research & evidence' })
    expect(() => parseSpringerStatus(html(), 'different-id')).toThrow('稿件')
    expect(() => parseSpringerStatus(html('With editor', 'invalid'), id)).toThrow('日期')
  })
  it('logs in through email/password with fresh form fields, then reads the correct manuscript', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: auth + '/gateway' } }))
      .mockResolvedValueOnce(new Response(emailPage))
      .mockResolvedValueOnce(new Response(passwordPage))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: url } }))
      .mockResolvedValueOnce(new Response(html()))
    expect((await querySpringerStatus(request, url, { email: 'author@example.com', password: 'fixture-password' })).status).toBe('With editor')
    expect(request.mock.calls[2]![1].body).toBe('_csrf=email-token&user_id=author%40example.com')
    expect(request.mock.calls[3]![1].body).toBe('_csrf=password-token&passwd=fixture-password')
    expect(request.mock.calls[4]![1].body).toBeUndefined()
  })
  it('reuses a logged-in session without sending credentials', async () => {
    const request = vi.fn().mockResolvedValue(new Response(html()))
    await querySpringerStatus(request, url, { email: 'author@example.com', password: '' })
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('reports failed authentication without retrying the password', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: auth + '/gateway/password' } }))
      .mockResolvedValueOnce(new Response(passwordPage))
      .mockResolvedValueOnce(new Response(passwordPage))
    await expect(querySpringerStatus(request, url, { email: 'author@example.com', password: 'fixture-password' })).rejects.toThrow('登录未成功')
    expect(request).toHaveBeenCalledTimes(3)
  })
})
