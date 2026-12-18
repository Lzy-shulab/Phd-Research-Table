// Runs in the publisher view. Read the DOM, including collapsed history and
// off-screen rows. Never collect input values, script contents or link targets.
;(() => {
  if (!document.body) return null
  const login = [
    ...document.querySelectorAll('input[type=password],input[autocomplete=one-time-code]')
  ].some((el) => el.getClientRects().length && el.checkVisibility())
  if (login) return { login: true }
  const root = document.body.cloneNode(true)
  root
    .querySelectorAll(
      'input,textarea,select,script,style,template,noscript,iframe,object,embed,canvas,svg,img,[contenteditable=true],.payment,.charges,.payment-stage,.charge-stage,.pending-status,.future-status,[data-status=pending],.sr-only,.u-visually-hidden'
    )
    .forEach((el) => el.remove())
  for (const node of root.querySelectorAll('*')) {
    for (const attr of [...node.attributes]) {
      if (attr.name === 'href' && attr.value.startsWith('#')) {
        node.setAttribute('aria-controls', attr.value.slice(1))
      }
      if (
        ![
          'id',
          'class',
          'role',
          'datetime',
          'aria-current',
          'aria-label',
          'data-test',
          'data-current-step-description',
          'data-manuscript-id',
          'data-status-history',
          'aria-controls',
          'data-status'
        ].includes(attr.name)
      )
        node.removeAttribute(attr.name)
    }
  }
  // On the Taylor dashboard the current marker can be a second copy of
  // the immediately preceding completed step. Remove only that presentation
  // duplicate before the page text and structured history are separated.
  for (const marker of root.querySelectorAll(
    '.submission-stage .step-progress-item.current-status'
  )) {
    const previous = marker.previousElementSibling
    if (!previous?.matches('.step-progress-item.completed-status')) continue
    const status = (row) => row.querySelector('.status')?.textContent.trim().toLowerCase()
    const date = (row) =>
      row.querySelector('time[datetime]')?.getAttribute('datetime') ??
      row.querySelector('.date')?.textContent.trim()
    if (
      status(marker) &&
      date(marker) &&
      status(marker) === status(previous) &&
      date(marker) === date(previous)
    )
      previous.remove()
  }
  const html = root.outerHTML
  for (const time of root.querySelectorAll('time[datetime]')) {
    const d = time.getAttribute('datetime').slice(0, 10)
    if (d && !time.textContent.includes(d)) time.append(' ' + d)
  }
  for (const el of root.querySelectorAll(
    'br,li,tr,div,p,h1,h2,h3,h4,section,article,dl,dt,dd,caption,details,dialog,summary'
  )) {
    el.before('\n')
    el.after('\n')
  }
  for (const el of root.querySelectorAll('td,th,span,time,label')) el.after(' ')
  return { login: false, html, text: document.title + '\n' + root.textContent }
})()
