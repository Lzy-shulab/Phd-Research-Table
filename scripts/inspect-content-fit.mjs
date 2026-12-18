// Measure individual glyph runs, including runs that spill out of a flex item
// but do not increase document.scrollWidth. Ignore intentional ellipses.
export function inspectContentFit() {
  const root = document.querySelector('.editor-page,.widget-sheet,.en-room[open]') ??
    document.querySelector('.desktop-panel,.mobile-shell,.login-page') ?? document.body
  const name = el => el.getAttribute('class')?.split(' ')[0] || el.tagName
  const issues = new Set()
  const visible = el => el.getClientRects().length && !el.closest('[hidden],[inert],svg,.sr-only') &&
    el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})
  const fields = 'button,input,textarea,select,[role="button"]'
  function clipped(el,rect) {
    const b = {left:rect.left,top:rect.top,bottom:rect.bottom,right:rect.right}
    for(let p=el.parentElement;p;p=p.parentElement) {
      const css=getComputedStyle(p)
      if (css.overflowY==='visible') continue
      const edge=p.getBoundingClientRect()
      b.top=Math.max(b.top,edge.top)
      b.bottom=Math.min(b.bottom,edge.bottom)
    }
    return b
  }
  const targets = Array.from(root.querySelectorAll(fields)).filter(visible)
  const boxes = targets.map(el => [el,clipped(el,el.getBoundingClientRect())])
    .filter(([,box]) => box.right-box.left > 4 && box.bottom-box.top > 4)
  const cross = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > 2 &&
    Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 3
  const lines = []
  const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode();node;node=walker.nextNode()) {
    const el=node.parentElement
    if(!node.textContent.trim() || !visible(el) || el.closest('option,select,textarea')) continue
    const range=document.createRange()
    range.selectNodeContents(node)
    const clips = []
    for (let p=el;p && p!==root;p=p.parentElement) {
      const css=getComputedStyle(p)
      if (css.overflowX !== 'visible' || css.overflowY !== 'visible') clips.push([p,css,p.getBoundingClientRect()])
    }
    for(const raw of range.getClientRects()) {
      const box=clipped(el,raw)
      for(const [p,css,b] of clips) {
        if (css.overflowY!=='visible' && css.overflowY!=='auto' && css.overflowY!=='scroll') {
          box.top=Math.max(box.top,b.top)
          box.bottom=Math.min(box.bottom,b.bottom)
        }
        if (css.overflowX!=='visible' && (raw.right>b.right+2 || raw.left<b.left-2)) {
          if (css.textOverflow!=='ellipsis' && css.webkitLineClamp==='none' && css.overflowX!=='auto')
            issues.add('clip '+name(el)+' in '+name(p))
          box.left=Math.max(box.left,b.left)
          box.right=Math.min(box.right,b.right)
        }
      }
      if (box.bottom-box.top<3 || box.right-box.left<2) continue
      if(box.left < -2 || box.right > innerWidth+2) issues.add('outside '+name(el))
      for(const [other,b] of boxes) {
        if(!other.contains(el) && cross(box,b)) issues.add('covered '+name(el)+' by '+name(other))
      }
      for(const [other,b] of lines) {
        if(other!==el && cross(box,b)) issues.add('text '+name(el)+' vs '+name(other))
      }
      lines.push([el,box])
    }
  }
  for(const [el,b] of boxes) {
    if (b.left < -2 || b.right > innerWidth+2) issues.add('outside '+name(el))
    if (el.matches('button:not(.compact-companion)') && el.scrollWidth > el.clientWidth+2 && getComputedStyle(el).textOverflow!=='ellipsis')
      issues.add('overflow '+name(el))
    for(const [other,c] of boxes) {
      if(other!==el && !el.contains(other) && !other.contains(el) && cross(b,c))
        issues.add('controls '+name(el)+' vs '+name(other))
    }
  }
  return [...issues]
}
