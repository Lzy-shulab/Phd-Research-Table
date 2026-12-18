import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const output = resolve('test-results/submissions', String(Date.now()))
const executablePath = process.env.WORKBENCH_TEST_EXECUTABLE
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(output, 'isolated-data'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1'
}
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
console.log(output)
const app = await electron.launch(
  executablePath
    ? { executablePath: resolve(executablePath), args: ['--workbench'], env }
    : { args: ['.', '--workbench'], env }
)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.setDefaultTimeout(9000)
const click = (name, host = page) => host.getByRole('button', { name, exact: true }).click()
const details = page.locator('.submission-detail')
const modal = page.locator('.submission-dialog')
const choose = (name) =>
  page.locator('.submission-record').filter({ hasText: name }).first().click()
const resize = (width, height) =>
  app.evaluate(
    ({ BrowserWindow }, [width, height]) => {
      const win = BrowserWindow.getAllWindows().find((window) =>
        window.webContents.getURL().includes('index.html')
      )
      win.setOpacity(0)
      win.showInactive()
      win.webContents.setBackgroundThrottling(false)
      win.setContentSize(width, height)
    },
    [width, height]
  )
async function shot(name) {
  await page.waitForTimeout(310)
  await page.screenshot({ path: join(output, name + '.png'), scale: 'css', animations: 'disabled' })
  const overflow = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        '.submissions-workspace,.submission-toolbar,.submission-groups,.submission-detail,.submission-detail-inner,.submission-dialog,.submission-edit-body,.submission-stage-row,.submission-review-row'
      )
    )
      .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.clientWidth, n.scrollWidth])
  )
  assert.deepEqual(overflow, [])
}
async function openWorkspace() {
  await page.getByRole('heading', { name: '今日计划', exact: true }).waitFor()
  await click('论文投稿', page.getByRole('navigation', { name: '科研工作空间' }))
  await page.locator('.submissions-workspace').waitFor()
}
const snapshot = () =>
  page.evaluate(async () => (await window.workbench.submissionsSnapshot()).data.submissions)
try {
  await resize(1480, 940)
  await openWorkspace()
  await shot('empty')
  const main = await page.evaluate(async () => {
    const api = window.workbench
    const unwrap = (result) => {
      if (!result.ok) throw Error(result.error.message)
      return result.data
    }
    const day = (offset) => {
      const now = new Date()
      now.setDate(now.getDate() + offset)
      return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
      ].join('-')
    }
    const projectId = unwrap(
      await api.createProject({ name: '多模态遥感解译', colorKey: 'blue', description: '' })
    ).id
    const record = async (title, journal, manuscriptId, stages, extra = {}) =>
      unwrap(
        await api.createSubmission({
          title,
          journal,
          manuscriptId,
          stages: stages.map(([name, offset]) => ({ name, occurredOn: day(offset) })),
          revisionDueDate: null,
          reminderDays: 3,
          reminderEnabled: true,
          notes: '',
          ...extra
        })
      )
    const paper = await record(
      'Cross-Season Land Cover Mapping with Sparse Multimodal Observations',
      'GIScience & Remote Sensing',
      'TGRS-2026-0834',
      [
        ['Submitted', -82],
        ['With editor', -80],
        ['Under review', -72],
        ['Decision in process', -19],
        ['Major revision', -16]
      ],
      {
        projectId,
        revisionDueDate: day(5),
        notes: '先核对图 3 和表 2 的样本范围，再把补充实验写进回复信。',
        reviewItems: [
          ['编辑', '统一正文与附录的图例。', true],
          ['审稿人 1', '补充跨季节测试集的采样说明。', true],
          ['审稿人 1', '增加不同标注比例下的对比实验。', false],
          ['审稿人 2', '报告三次独立训练的标准差。', false]
        ].map(([reviewer, content, completed]) => ({
          id: crypto.randomUUID(),
          reviewer,
          content,
          completed,
          taskId: null,
          materialLink: 'D:/example/notes.md'
        }))
      }
    )
    await record('多尺度表征在城市形态识别中的泛化能力', '地理学报', 'GEO-025', [
      ['已投稿', -64],
      ['外审中', -56]
    ])
    await record(
      'Open Vocabulary Segmentation for Long-Tailed Satellite Imagery',
      'Pattern Recognition',
      'PR-018',
      [
        ['Submitted', -54],
        ['With editor', -52],
        ['Editor invited', -52],
        ['Under review', -39],
        ['Required reviews completed', -31],
        ['Decision', -23],
        ['Minor revision', -21],
        ['Resubmitted', -12],
        ['With Editor', -11],
        ['Under review', -8]
      ]
    )
    await record('面向复杂地物的可解释变化检测方法', '遥感学报', 'RS-058', [['With editor', -9]])
    await record(
      'A Reproducible Benchmark for Urban Expansion',
      'Remote Sensing of Environment',
      'RSE-128',
      []
    )
    await record(
      'Estimating Vegetation Dynamics at the Urban Fringe',
      'Ecological Indicators',
      'EI-32',
      [
        ['Submitted', -119],
        ['Accepted', -15]
      ],
      { revisionDueDate: day(-39), ended: true }
    )
    return paper
  })
  await choose('Cross-Season')
  await shot('desk')
  assert.equal(await page.locator('.submission-record').count(), 6)
  assert.equal(await details.locator('.submission-stage').count(), 5)
  assert.equal(await details.locator('.review-group').count(), 3)
  await click('看板')
  await shot('board')
  await choose('Open Vocabulary')
  assert.equal(await details.locator('.submission-stage').count(), 10)
  assert.equal(await details.locator('.stage-leg > span').nth(1).innerText(), '同日')
  const stops = details.locator('.submission-stage')
  await stops.last().focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  assert.ok(await stops.nth(1).evaluate((n) => document.activeElement === n))
  assert.equal(await stops.last().getAttribute('aria-current'), 'step')
  const colors = await details
    .locator('.submission-status-dot')
    .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).backgroundColor))
  assert.equal(colors[0], colors.at(-1))
  assert.ok(new Set(colors).size >= 3)
  await shot('ten')
  await choose('A Reproducible')
  await details.getByText('暂无状态记录').waitFor()
  await choose('多尺度表征')
  assert.equal(await details.locator('.submission-stage').count(), 2)
  await page.getByLabel('投稿记录排序').selectOption('deadline')
  assert.match(await page.locator('.submission-record').first().innerText(), /Cross-Season/)
  await page.getByLabel('搜索投稿记录').fill('标注比例')
  assert.equal(await page.locator('.submission-record').count(), 1)
  await click('清除投稿搜索')
  await page.getByLabel('投稿记录排序').selectOption('group')
  await choose('Cross-Season')
  await click('更新投稿 ' + main.title)
  await click('添加状态', modal)
  await modal.getByLabel('状态 6 名称').fill('修订稿复核')
  await shot('progress')
  await click('保存投稿记录', modal)
  await modal.waitFor({ state: 'hidden' })
  assert.equal(await details.locator('.submission-stage').count(), 6)
  await details.locator('.review-read').nth(2).click()
  await modal
    .locator('.review-response textarea:visible')
    .fill('We added an ablation study in Table 4.')
  await modal.locator('.submission-review-row').nth(2).getByLabel('保存时同步为任务').check()
  assert.equal(
    await page.evaluate(async () => (await window.workbench.desktopTasks()).data.tasks.length),
    0
  )
  await click('批量导入意见', modal)
  await modal.getByLabel('粘贴审稿意见').fill('Reviewer 3\n1. Include error bars.\n2. Define k.')
  await click('取消', modal)
  await click('保留草稿并关闭')
  await modal.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(async () => (await window.workbench.desktopTasks()).data.tasks.length), 0)
  await details.locator('.review-read').nth(2).click()
  assert.match(await modal.locator('.review-import textarea').inputValue(), /Define k/)
  await click('添加 2 条意见', modal)
  await shot('reviews')
  await click('保存投稿记录', modal)
  await modal.waitFor({ state: 'hidden' })
  await details.locator('.review-check input').nth(2).check()
  await page.waitForFunction(async () =>
    (await window.workbench.desktopTasks()).data.tasks.some((t) => t.status === 'completed')
  )
  const saved = (await snapshot()).find((item) => item.id === main.id)
  assert.equal(saved.reviewItems.length, 6)
  assert.equal(await page.evaluate(async () => (await window.workbench.desktopTasks()).data.tasks.length), 1)
  assert.ok(saved.reviewItems[2].completed)
  assert.ok(saved.reviewItems[2].response.includes('Table 4'))
  assert.equal(saved.currentStage, '修订稿复核')
  const path = join(output, 'response.md')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, path)
  await click('导出回复信草稿')
  await page.getByText('回复信已导出', { exact: true }).waitFor()
  const letter = readFileSync(path, 'utf8')
  assert.ok(
    letter.includes('Table 4') &&
      letter.includes('## Reviewer 3') &&
      !letter.includes('example/notes')
  )
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: '全局搜索' })
  await click('投稿', search)
  await search.getByRole('combobox').fill('ablation')
  await search.getByRole('option').filter({ hasText: 'Table 4' }).waitFor()
  await shot('search-review')
  await page.keyboard.press('Enter')
  await modal.getByRole('button', { name: '审稿与回复', pressed: true }).waitFor()
  await search.waitFor({ state: 'hidden' })
  assert.match(await modal.locator('.review-response textarea:focus').inputValue(), /ablation/)
  await shot('edit-review')
  await click('取消', modal)
  await modal.waitFor({ state: 'hidden' })
  await page.evaluate(async () => {
    await window.workbench.setAppearance('dark')
    await window.workbench.updateInterfacePreferences({ fontSize: 18 })
  })
  await resize(1100, 700)
  await page.reload()
  await openWorkspace()
  await choose('Open Vocabulary')
  await shot('small-dark')
  await click('更新投稿 ' + (await details.locator('h2').innerText()))
  await shot('edit-small')
  await click('取消', modal)
  await click('新增投稿')
  await modal.getByLabel('投稿论文标题').fill('多视角测量')
  await modal.getByLabel('投稿期刊或会议').fill('遥感学报')
  await modal.getByLabel('登记首次进度').check()
  await click('保存投稿记录', modal)
  await modal.waitFor({ state: 'hidden' })
  await details.getByText('多视角测量', { exact: true }).waitFor()
  assert.equal(await details.locator('.submission-stage').count(), 1)
  await page.getByLabel('搜索投稿记录').fill('没有这个标题')
  await click('清除搜索和筛选')
  assert.equal(await page.locator('.submission-record').count(), 7)
  assert.deepEqual(errors, [])
  console.log(
    'PASS submission index, board, stage dates and keyboard, review import, task and response letter, new manuscript, small and large windows'
  )
} catch (error) {
  await page.screenshot({ path: join(output, 'failure.png'), scale: 'css' }).catch(() => {})
  console.error(errors)
  throw error
} finally {
  await app.close()
}
