// Evaluated only on the official submission dashboard. No account fields are needed.
(function (wanted) {
  if (location.origin !== 'https://rp.tandfonline.com') return null
  const cards = Array.from(document.querySelectorAll('.submission-list-item'))
  if (!cards.length) return null
  function text(node, selector) {
    const el = node.querySelector(selector)
    return el ? el.textContent.trim() : ''
  }
  function step(item) {
    const time = item.querySelector('time[datetime]')
    return {
      date: (time && time.getAttribute('datetime')) || text(item, '.date'),
      status: text(item, '.status')
    }
  }
  return cards.filter(card =>
    !wanted || text(card, '.submission-id span').toLowerCase() === wanted
  ).map(card => {
    const stages = Array.from(card.querySelectorAll('.submission-stage .step-progress-item'))
      .filter(item => !item.closest('.payment,.charges,.payment-stage,.charge-stage') &&
        !item.matches('.pending-status,.future-status'))
    return {
      manuscriptId: text(card, '.submission-id span'),
      title: text(card, '.detail.title .info'),
      journal: text(card, '.detail.journal .info'),
      status: text(card, '.detail.status .info'),
      history: stages.map(step),
      current: stages.filter(item => item.matches('.current-status')).map(step)
    }
  })
})
