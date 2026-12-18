import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Samples actual composited surfaces, including translucent glass and gradients.
export async function captureContrast(page, output, name) {
  const directory=join(output,'contrast')
  mkdirSync(directory,{recursive:true})
  const text=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1
    const context=canvas.getContext('2d',{willReadFrequently:true})
    const rgba=value=>{context.clearRect(0,0,1,1);context.fillStyle=value;context.fillRect(0,0,1,1);return [...context.getImageData(0,0,1,1).data]}
    const results=[]
    const inspect=(element,rect,label,placeholder=false)=>{
      let left=rect.left,right=rect.right,top=rect.top,bottom=rect.bottom
      for(let parent=element;parent;parent=parent.parentElement){
        const css=getComputedStyle(parent),bounds=parent.getBoundingClientRect()
        if(css.overflowX!=='visible'){left=Math.max(left,bounds.left);right=Math.min(right,bounds.right)}
        if(css.overflowY!=='visible'){top=Math.max(top,bounds.top);bottom=Math.min(bottom,bounds.bottom)}
      }
      if(right<=left||bottom<=top)return
      rect={x:left,y:top,left,right,top,bottom,width:right-left,height:bottom-top}
      if(!rect.width||!rect.height||rect.left<0||rect.top<0||rect.right>innerWidth||rect.bottom>innerHeight)return
      if(element.closest('[inert],[aria-hidden=true],button:disabled,input:disabled,select:disabled,textarea:disabled,[aria-disabled=true]'))return
      const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
      if(!hit||!(element.contains(hit)||(hit!==document.body&&hit!==document.documentElement&&hit.contains(element))))return
      const style=getComputedStyle(element,placeholder?'::placeholder':undefined)
      if(style.visibility!=='visible'||style.display==='none')return
      let opacity=1
      for(let parent=element;parent;parent=parent.parentElement)opacity*=Number(getComputedStyle(parent).opacity)
      if(opacity<.05)return
      const color=rgba(style.color);color[3]*=opacity
      const size=parseFloat(style.fontSize),weight=parseInt(style.fontWeight)||400
      results.push({text:label.slice(0,100),tag:element.tagName,class:element.className,rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},color,size,threshold:size>=24||(size>=18.66&&weight>=700)?3:4.5})
    }
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    while(walker.nextNode()){
      const node=walker.currentNode,element=node.parentElement,label=node.textContent.trim()
      if(!label||!element||element.closest('script,style,.pdf-text-layer,.textLayer'))continue
      const range=document.createRange();range.selectNodeContents(node)
      for(const rect of range.getClientRects())inspect(element,rect,label)
    }
    for(const element of document.querySelectorAll('input,textarea')){
      if(['checkbox','radio','range','file','hidden','password'].includes(element.type))continue
      const label=element.value||element.placeholder
      if(label)inspect(element,element.getBoundingClientRect(),label,!element.value)
    }
    return results
  })
  const mask=await page.addStyleTag({content:'* { -webkit-text-fill-color:transparent !important; text-shadow:none !important } svg text { fill:transparent !important }'})
  try { await page.screenshot({path:join(directory,name+'.png'),scale:'css'}) }
  finally { await mask.evaluate(element=>element.remove()) }
  writeFileSync(join(directory,name+'.json'),JSON.stringify(text))
}
