import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const output = resolve('test-results/workbench-motion', String(Date.now()))
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(output, 'profile'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1'
}
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
const fixture = readFileSync('tests/fixtures/translation-check.pdf')
const files = Array.from({ length: 30 }, (_, i) => {
  const path = join(output, 'Paper-' + i + '.pdf')
  writeFileSync(path, Buffer.concat([fixture, Buffer.from('\n% Motion fixture ' + i)]))
  return path
})
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(
  exe ? { executablePath: exe, args: ['--workbench'], env } : { args: ['.'], env }
)
app.context().setDefaultTimeout(9000)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 6500 })
const button = (name) => page.getByRole('button', { name, exact: true })
const nav = (section) => page.locator('.dock-item[data-section="' + section + '"]').click()
const setMode = async (mode) => {
  assert.ok((await page.evaluate((value) => window.workbench.setMotionPreference(value), mode)).ok)
  await wait((value) => document.documentElement.dataset.motion === value, mode)
}
const resize = async (width, height) => {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const window = BrowserWindow.getAllWindows()[0]
      window.webContents.setBackgroundThrottling(false)
      window.setContentSize(...size)
      window.showInactive()
    },
    [width, height]
  )
  await wait(
    ([w, h]) => Math.abs(innerWidth - w) <= 4 && Math.abs(innerHeight - h) <= 4,
    [width, height]
  )
}
const preview = process.argv.includes('--capture')
const task = page.locator('.today-task-section .task-checkbox').first()

// Sample actual frames in the desktop renderer. Captures are optional and
// never require a live account, a network request, or a production profile.
async function trace(mode, name, selector, region, action, duration) {
  const folder = join(output, mode, name)
  const clip = await region.boundingBox()
  if (name === 'flight' || name === 'landing') {
    clip.y -= 28
    clip.height += 33
    clip.x -= 6
    clip.width += 12
  }
  const snap = (index) =>
    page.screenshot({ clip, path: join(folder, index + '.png'), scale: 'css' })
  if (preview) {
    mkdirSync(folder, { recursive: true })
    await snap(0)
  }
  await page.evaluate(
    ({ selector, duration }) => {
      const marker = document.querySelector(selector)
      const started = performance.now()
      window.motionSamples = []
      const record = () => {
        const now = Math.round(performance.now() - started)
        const box = marker.getBoundingClientRect()
        window.motionSamples.push([now, Math.round(box.x * 10) / 10, Math.round(box.y * 10) / 10])
        if (now < duration + 150) requestAnimationFrame(record)
      }
      record()
    },
    { selector, duration }
  )
  await action()
  const start = performance.now()
  if (preview) {
    for (const [i, fraction] of [0.08, 0.31, 0.52, 0.8, 1.15].entries()) {
      await page.waitForTimeout(Math.max(0, duration * fraction - (performance.now() - start)))
      await snap(i + 1)
    }
  }
  await wait((ms) => window.motionSamples.at(-1)[0] >= ms, duration + 150)
  const samples = await page.evaluate(() => window.motionSamples)
  const xs = samples.map((row) => row[1])
  const count = new Set(xs).size
  if (preview) writeFileSync(join(folder, 'motion.json'), JSON.stringify({ mode, name, samples }))
  assert.ok(Math.abs(xs.at(-1) - xs[0]) > 10, name + ' did not change destination')
  assert.ok(mode === 'full' ? count > 3 : count <= 2, name + ' ' + mode + ' positions: ' + count)
  console.log('PASS', mode, name, count, 'positions')
}

try {
  await page.locator('.planner-workspace').waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await resize(1440, 900)
  const { today, titles } = await page.evaluate(async (files) => {
    const b = window.workbench
    const ok = (result) => {
      if (!result.ok) throw Error(result.error.message)
      return result.data
    }
    ok(await b.setAppearance('light'))
    const today = new Date().toLocaleDateString('en-CA')
    const study = ok(
      await b.createProject({ name: '跨场景迁移', colorKey: 'blue', description: '' })
    )
    const writing = ok(
      await b.createProject({ name: '返修稿', colorKey: 'amber', description: '' })
    )
    for (const [index, title] of [
      '核对基线模型',
      '复查实验记录',
      '整理审稿意见',
      '补充对照实验'
    ].entries()) {
      ok(
        await b.createTask({
          title,
          scheduledDate: today,
          projectId: index === 2 ? writing.id : study.id
        })
      )
    }
    const goals = ok(await b.researchReport()).settings
    goals.goals.month.tasks = 4
    goals.goals.month.papers = 8
    ok(await b.saveReportSettings(goals))
    ok(await b.importPapers(files, null, false))
    const papers = ok(await b.librarySnapshot()).papers
    for (const [i, item] of papers.entries()) {
      ok(
        await b.updatePaper(item.id, {
          title: i
            ? '跨数据集视觉表征学习实验 ' + i
            : 'How Task-Specific Representations Change Across Domains Under Different Sampling Conditions',
          journal: 'Pattern Recognition',
          year: '2026',
          authors: 'M. Chen, L. Li',
          pageCount: 12,
          readPage: 3,
          maxReadPage: 7,
          readProgress: 58,
          readingStatus: 'reading'
        })
      )
    }
    const titles = Array.from(
      { length: 17 },
      (_, i) => '研究成果 ' + String(i + 1).padStart(2, '0')
    )
    for (const [i, title] of titles.entries())
      ok(
        await b.createPublication(null, {
          title,
          journal: 'Pattern Recognition',
          authors: 'M. Chen',
          publishedDate: '2025-10-' + String(28 - i).padStart(2, '0'),
          doi: '',
          casPartition: '',
          jcrQuartile: '',
          notes: ''
        })
      )
    const stages = [
      'Submitted',
      'With Editor',
      'Under Review',
      'Major Revision',
      'Revision Submitted',
      'Reviewers Invited',
      'Reviews Completed',
      'Decision in Process'
    ].map((name, i) => ({
      name,
      occurredOn: '2026-09-' + ['01', '01', '06', '11', '16', '19', '22', '26'][i]
    }))
    for (const count of [8, 5])
      ok(
        await b.createSubmission({
          title: '跨场景迁移 ' + count,
          journal: 'Pattern Recognition',
          manuscriptId: 'PR-' + count,
          stages: stages.slice(0, count),
          revisionDueDate: null,
          reminderEnabled: false,
          reminderDays: 3,
          notes: ''
        })
      )
    return { today, titles }
  }, files)
  await page.reload()
  await task.waitFor()
  await setMode('full')
  await page.waitForTimeout(550)
  const date = page.locator('.sidebar [data-day="' + today + '"]')
  await date.hover()
  const leaf = page.locator('.day-leaf')
  await leaf.waitFor()
  assert.equal(await leaf.locator('li').count(), 3)
  assert.equal(await date.locator('.day-projects i').count(), 2)
  await page.keyboard.press('Escape')
  await leaf.waitFor({ state: 'detached' })
  await page.mouse.move(15, 30)
  await page.keyboard.press('Tab')
  await date.focus()
  await leaf.waitFor()
  await page.keyboard.press('Escape')
  await leaf.waitFor({ state: 'detached' })

  const header = page.locator('.planner-workspace .workspace-header')
  for (const mode of ['full', 'reduced']) {
    await setMode(mode)
    await task.focus()
    await trace(mode, 'advance', '.pal-progress-star', header, () => page.keyboard.press('Space'), 510)
    assert.equal(await page.locator('.today-progress-count strong').innerText(), '1')
    assert.ok(
      await task.evaluate((node) => document.activeElement === node),
      'Keyboard focus should advance with the list'
    )
    if (!(await page.locator('.today-collapsible').evaluate((node) => node.open)))
      await page.locator('.today-collapsible summary').click()
    const restore = page.locator('.today-collapsible .task-checkbox').first()
    await restore.waitFor()
    await trace(mode, 'return', '.pal-progress-star', header, () => restore.click(), 510)
    assert.equal(await page.locator('.today-progress-count strong').innerText(), '0')
    assert.equal(await page.locator('.today-task-section .task-checkbox').count(), 4)
  }
  await setMode('full')
  // Reverse a confirmed update while the progress star is still travelling.
  await task.focus()
  await page.keyboard.press('Space')
  await wait(() => document.querySelector('.today-progress-count strong')?.textContent === '1')
  await wait(
    () =>
      new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.pal-progress-star')).transform)
        .m41 > 11
  )
  await page.locator('.today-collapsible').evaluate((element) => {
    element.open = true
    element.querySelector('.task-checkbox').click()
  })
  await wait(
    () =>
      document.querySelector('.today-progress-count strong')?.textContent === '0' &&
      new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.pal-progress-star')).transform)
        .m41 === 8
  )
  console.log('PASS interrupted progress reversal')
  await page.locator('.planner-nav button').last().click()
  const folder = page.locator('.plan-note.project-blue')
  await folder.locator('.task-checkbox').first().click()
  await folder.getByText('已完成 1 / 3').waitFor()
  await page.getByLabel('筛选任务', { exact: true }).fill('对照实验')
  await wait(() => document.querySelectorAll('.plan-note').length === 1)
  assert.equal(await folder.locator('.plan-note-count').innerText(), '已完成 1 / 3')
  assert.match(await folder.locator('.project-meter span').getAttribute('style'), /0\.333/)
  console.log('PASS day index, keyboard handoff and filtered folder totals')

  await nav('literature')
  await page.getByRole('group', { name: '文献显示方式' }).getByRole('button', { name: '平铺', exact: true }).click()
  const cards = page.locator('.paper-grid .paper-card')
  await cards.first().locator('img').waitFor()
  await cards.first().locator('.paper-title').hover()
  const slip = page.locator('.catalog-slip')
  await slip.waitFor()
  const position = await slip.locator('.catalog-position').innerText()
  assert.match(position, /第 3 页/)
  assert.match(position, /最远读至第 7 页/)
  await page.keyboard.press('Escape')
  await slip.waitFor({ state: 'detached' })
  await cards.first().locator('.paper-cover-button').hover()
  await slip.waitFor()
  const reference = await cards.nth(12).getAttribute('data-paper-id')
  await cards
    .nth(12)
    .evaluate((node) => node.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await slip.waitFor({ state: 'detached' })
  const inView = async (selector) => {
    const node = page.locator(selector + '[data-paper-id="' + reference + '"]')
    await node.waitFor()
    await page.waitForTimeout(280)
    assert.ok(
      await node.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const view = element.closest('.library-scroll').getBoundingClientRect()
        return box.top >= view.top - 1 && box.bottom <= view.bottom + 1
      }),
      selector + ' lost the reference paper'
    )
  }
  await button('列表').click()
  await inView('.paper-compact-row')
  await button('平铺').click()
  await inView('.paper-card')
  await button('卡片').click()
  await inView('.folio-slot[data-offset="0"]')
  console.log('PASS preview dismissal, separate reading positions and anchored list/card switch')

  await nav('outputs')
  const ruler = page.getByRole('slider', { name: '按序号选择成果' })
  await ruler.waitFor()
  await ruler.focus()
  const chosen = async (i) => {
    await wait(
      (text) => document.querySelector('.fan-description h2 button')?.textContent === text,
      titles[i]
    )
    assert.equal(await ruler.inputValue(), String(i + 1))
  }
  await ruler.press('End')
  await chosen(16)
  await ruler.press('ArrowLeft')
  await chosen(15)
  const track = await ruler.boundingBox()
  await page.mouse.click(track.x + track.width / 2, track.y + track.height / 2)
  await chosen(8)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width - 2, track.y + track.height / 2, { steps: 8 })
  await page.mouse.move(track.x + 1, track.y + track.height / 2, { steps: 6 })
  await page.mouse.up()
  await chosen(0)
  await ruler.press('End')
  await ruler.press('Home')
  await chosen(0)
  console.log('PASS long fan ruler, pointer, Home/End and single-step keyboard navigation')

  await nav('submissions')
  await page.locator('.submission-record').filter({ hasText: '跨场景迁移 5' }).click()
  const short = page.locator('.submission-detail').filter({ hasText: '跨场景迁移 5' })
  await short.waitFor()
  const stops = short.locator('.submission-stage')
  assert.deepEqual(await short.locator('.stage-leg > span').allInnerTexts(), [
    '同日',
    '5 天',
    '5 天',
    '5 天'
  ])
  await page.mouse.move(10, 30)
  await page.waitForTimeout(520)
  await stops.nth(0).hover()
  await stops.nth(3).hover()
  await stops.nth(1).hover()
  await page.mouse.move(10, 30)
  await wait(() => {
    const track = document.querySelector(
      '.submission-detail:has(.submission-stage:nth-child(5):last-child)'
    )
    const marker = track.querySelector('.route-plane')
    const last = track.querySelector('.submission-stage:last-child')
    return (
      last.dataset.preview === 'true' &&
      !marker.getAnimations().length &&
      Math.abs(marker.getBoundingClientRect().x - last.getBoundingClientRect().x) < 4
    )
  })
  console.log('PASS interrupted stage preview returns to current submission')
  for (const mode of ['full', 'reduced']) {
    await setMode(mode)
    await trace(
      mode,
      'flight',
      '.submission-detail:has(.submission-stage:nth-child(5):last-child) .route-plane',
      short.locator('.submission-timeline'),
      () => stops.nth(1).hover(),
      390
    )
    assert.equal(await stops.last().getAttribute('aria-current'), 'step')
    await trace(
      mode,
      'landing',
      '.submission-detail:has(.submission-stage:nth-child(5):last-child) .route-plane',
      short.locator('.submission-timeline'),
      () => page.mouse.move(10, 30),
      390
    )
    await stops.last().focus()
    await page.keyboard.press('Home')
    await wait(() =>
      document.activeElement?.matches('.submission-stage:first-child[data-preview=true]')
    )
    await page.keyboard.press('ArrowRight')
    assert.ok(await stops.nth(1).evaluate((node) => node === document.activeElement))
    assert.equal(await stops.last().getAttribute('aria-current'), 'step')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(420)
  }
  await resize(1100, 700)
  await page.locator('.submission-record').filter({ hasText: '跨场景迁移 8' }).click()
  const long = page.locator('.submission-detail').filter({ hasText: '跨场景迁移 8' })
  await long.scrollIntoViewIfNeeded()
  await long.locator('.submission-stage').last().focus()
  await wait(() =>
    Array.from(document.querySelectorAll('.submission-timeline')).every((route) => {
      const plane = route.querySelector('.route-plane').getBoundingClientRect()
      const dot = route.querySelector('[data-preview=true] i').getBoundingClientRect()
      return Math.abs(plane.left - dot.left) < 9 && Math.abs(plane.bottom - dot.top) < 8
    })
  )
  console.log('PASS same-day intervals, preview vs actual stage, route resize and wrapped rows')

  await nav('reports')
  await page.locator('.goal-orbits').waitFor()
  const orbit = await page.locator('.orbit-diagram').boundingBox()
  await page.mouse.move(orbit.x + orbit.width * (0.5 + 102 / 252), orbit.y + orbit.height / 2)
  await wait(
    () =>
      getComputedStyle(document.querySelector('[data-icon=tasks].orbit-context')).opacity === '1'
  )
  assert.equal(await page.locator('[data-icon=tasks] strong').innerText(), '25%')
  await page.mouse.move(10, 30)
  await page.locator('.report-goal[data-metric=papers] button').first().focus()
  await wait(
    () =>
      getComputedStyle(document.querySelector('[data-icon=papers].orbit-context')).opacity === '1'
  )
  assert.deepEqual(errors, [])
  console.log('PASS two-way orbit highlighting, no renderer errors', output)
} catch (error) {
  await page.screenshot({ path: join(output, 'issue.png'), scale: 'css' })
  console.error('Test output', output)
  throw error
} finally {
  await app.close()
}
