export const article = {
  title: 'Urban heat exposure from multi-temporal satellite observations',
  journal: 'Remote Sensing of Environment',
  manuscriptId: 'RSE-D-26-04172',
  revisionDueDate: '2026-12-28',
  stages: [
    ['Submitted', '2026-09-15'],
    ['Technical check passed', '2026-09-16'],
    ['With editor', '2026-09-16'],
    ['Under review', '2026-09-24'],
    ['Reviewer invited', '2026-09-24'],
    ['Under review', '2026-09-24'],
    ['Reviews completed', '2026-11-27'],
    ['Major revision', '2026-12-04']
  ].map(([name, occurredOn]) => ({ name, occurredOn }))
}
export const pastedText = [
  article.title,
  article.journal,
  article.manuscriptId,
  'Revise by ' + article.revisionDueDate,
  ...article.stages.map((row) => row.name + ' ' + row.occurredOn)
].join('\n')
export const reply = (papers) => ({
  choices: [{ message: { content: JSON.stringify({ papers }) } }]
})

export async function findReader(desktop) {
  const until = Date.now() + 10000
  while (Date.now() < until) {
    const reader = desktop.windows().find((win) => win.url().includes('journal.html'))
    if (reader) {
      reader.setDefaultTimeout(8000)
      await desktop.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((w) =>
          w.webContents.getURL().includes('journal.html')
        )
        win.setOpacity(0)
        win.showInactive()
      })
      await reader.locator('.welcome .intro,.reader-bar').first().waitFor()
      return reader
    }
    await new Promise((done) => setTimeout(done, 80))
  }
  throw Error('The desktop did not open the manuscript reader')
}
