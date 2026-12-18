// Reveal the actual edge target before exercising a desktop shortcut.
export async function expandRail(rail) {
  const hub = rail.locator('#workbench')
  await hub.waitFor()
  if (await hub.getAttribute('aria-expanded') !== 'true') {
    await rail.mouse.move(1,1)
    await hub.hover()
  }
  await rail.waitForFunction(() => {
    const wheel = document.querySelector('.rail-dial')
    return document.documentElement.dataset.dialOpen === 'true' && wheel && !wheel.inert &&
      !wheel.getAnimations().length && !wheel.querySelector('.dial-glass').getAnimations().length
  })
}
export async function openShortcut(rail, name) {
  await expandRail(rail)
  await rail.getByRole('button',{name,exact:true}).click()
}
