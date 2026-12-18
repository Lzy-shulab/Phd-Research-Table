import { describe, expect, it } from 'vitest'
import {
  submissionConnectionSchema,
  submissionProvider,
  taylorDashboardUrl
} from '../src/domain/submission-sync'
import {
  isTaylorUrl,
  matchTaylorStatus,
  secureTaylorCallback
} from '../src/main/submissions/taylor'

const target = {
  manuscriptId: '100000001',
  title: 'Mapping trees across time',
  journal: 'Example Journal'
}
const entry = {
  ...target,
  status: 'With Journal Administrator',
  current: [{ status: 'With Journal Administrator', date: '12 December 2026' }]
}

describe('Taylor & Francis Submission Portal', () => {
  it('imports a completed dated timeline with no active step only if the decision agrees', () => {
    const final = {
      ...entry,
      status: 'Accepted',
      current: [],
      history: [
        { date: '11 Dec 2026', status: 'Submitted' },
        { date: '14 Dec 2026', status: 'Accepted' }
      ]
    }
    expect(matchTaylorStatus([final], target)).toMatchObject({
      status: 'Accepted',
      statusDate: '2026-12-14',
      history: [{ name: 'Submitted' }, { name: 'Accepted' }]
    })
    expect(() => matchTaylorStatus([{ ...final, status: 'Rejected' }], target)).toThrow(/日期/)
  })
  it('removes tracking data and accepts only the official dashboard', () => {
    const url = taylorDashboardUrl + '&_gl=fixture&destination=https://example.test/'
    expect(submissionProvider(url)).toBe('taylor-francis')
    expect(submissionConnectionSchema.parse({ url, email: 'author@example.test' }).url).toBe(
      taylorDashboardUrl
    )
    for (const wrong of [
      'http://rp.tandfonline.com/dashboard/',
      'https://rp.tandfonline.com.external.test/dashboard/',
      'https://user@rp.tandfonline.com/',
      'https://rp.tandfonline.com:444/',
      'https://accounts.taylorfrancis.com/identity/'
    ]) {
      expect(submissionProvider(wrong)).toBeNull()
    }
  })
  it('upgrades only the publisher callback and confines navigation to the login hosts', () => {
    expect(secureTaylorCallback('http://new-api.taylorfrancis.com/callback?example=1')).toBe(
      'https://new-api.taylorfrancis.com/callback?example=1'
    )
    expect(secureTaylorCallback('http://other.test/')).toBeNull()
    expect(secureTaylorCallback('http://example@new-api.taylorfrancis.com/')).toBeNull()
    expect(isTaylorUrl('http://new-api.taylorfrancis.com/callback')).toBe(false)
    expect(isTaylorUrl('https://accounts.taylorfrancis.com/identity/')).toBe(true)
    expect(isTaylorUrl('https://api.taylorfrancis.com.bad.test/')).toBe(false)
  })
  it('matches one paper and takes its dated current step', () => {
    const other = { ...entry, manuscriptId: '100000011', status: 'Accepted' }
    expect(matchTaylorStatus([other, entry], target)).toEqual({
      status: entry.status,
      statusDate: '2026-12-12'
    })
    expect(
      matchTaylorStatus([entry], {
        ...target,
        manuscriptId: '',
        title: 'Mapping Trees — across Time'
      }).status
    ).toBe(entry.status)
    expect(() => matchTaylorStatus([other, entry], { ...target, manuscriptId: '' })).toThrow(/唯一/)
    expect(() => matchTaylorStatus([other], target)).toThrow(/未找到/)
    expect(() => matchTaylorStatus([entry], { ...target, title: 'Another paper' })).toThrow(/唯一/)
  })
  it('never substitutes another date, previous stage, or the charges field', () => {
    expect(() => matchTaylorStatus([{ ...entry, current: [] }], target)).toThrow(/日期/)
    expect(() => matchTaylorStatus([{ ...entry, status: 'Quote Accepted' }], target)).toThrow(
      /日期/
    )
    expect(() =>
      matchTaylorStatus(
        [{ ...entry, current: [{ status: entry.status, date: '31 February 2026' }] }],
        target
      )
    ).toThrow(/日期/)
  })
})
