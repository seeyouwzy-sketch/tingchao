/* From Tide/Web via Tide/Tools/sync-reader.mjs */
'use strict'
const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN',{granularity:'word'}) : null
function setLineText(span,text) {
  if (!words || text.length<12) {span.textContent=text;return}
  const pieces=document.createDocumentFragment()
  for (const part of words.segment(text)) {
    const word=part.segment
    if (word.length>=2 && word.length<=8 && /\p{Script=Han}/u.test(word)) {
      const group=document.createElement('em')
      group.className='phrase'
      group.textContent=word
      pieces.append(group)
    } else pieces.append(word)
  }
  span.replaceChildren(pieces)
}

'use strict'
// WebKit owns touchpad deltas, momentum and keyboard-free scrolling. Only animate
// our own moves when following new paragraphs or using an explicit navigation key.
class Reader {
  constructor(box,rail,flow) {
    this.box=box
    this.rail=rail
    this.flow=flow
    this.rows=[]
    this.focus=0
    this.to=null
    this.near=[]
    this.last=0
    this.resize=new ResizeObserver(()=>this.layout(true))
    this.resize.observe(box)
    box.addEventListener('wheel',e=>{
      if (!e.deltaY) return
      this.to=null
      this.flow.mode(false,clock())
      this.flow.held=this.end()-box.scrollTop>3 || (e.deltaY<0 && box.scrollTop>0)
      active()
    },{passive:true})
    box.addEventListener('scroll',()=>{
      if (this.to || Math.abs(box.scrollTop-this.last)<.5) return
      this.flow.held=this.end()-box.scrollTop>3
      this.flow.interaction=clock()
      this.paint()
    },{passive:true})
  }
  end() { return Math.max(0,this.box.scrollHeight-this.box.clientHeight) }
  sync(initial=false) {
    const source=this.flow.lines
    if (!initial && this.rows.at(-1)?.line===source.at(-1)) return
    const anchor=this.flow.held ? this.rows[this.focus] : null
    const offset=anchor ? anchor.y-this.box.scrollTop : 0
    if (initial) {
      this.rows=[]
      this.rail.replaceChildren()
      this.to=null
    }
    while (this.rows.length && this.rows[0].line!==source[0]) {
      this.rows.shift().el.remove()
    }
    for (let i=this.rows.length; i<source.length; i++) {
      const line=source[i]
      const el=document.createElement('div')
      el.className='verse'
      const span=document.createElement('span')
      setLineText(span,line.text)
      el.append(span)
      if (line.fresh && !initial) el.classList.add('fresh')
      this.rail.append(el)
      this.rows.push({line,el,y:0})
    }
    this.layout(initial,anchor,offset)
  }
  layout(instant, anchor=this.flow.held && this.rows[this.focus], offset=0) {
    if (!this.rows.length) return
    const head=this.rows[0].el, last=this.rows.at(-1).el, h=this.box.clientHeight
    const style=getComputedStyle(this.box)
    const band=name=>parseFloat(style.getPropertyValue(name))*h/100
    const center=band('--focus')
    this.above=band('--above')
    this.below=band('--below')
    this.feather=h*.09
    this.rail.style.paddingTop=Math.max(0,center-head.offsetHeight/2)+'px'
    this.rail.style.paddingBottom=Math.max(0,h-center-last.offsetHeight/2)+'px'
    for (const row of this.rows) row.y=row.el.offsetTop+row.el.offsetHeight/2-center
    if (anchor) {
      // New text below the viewport must not move the passage being read.
      if (this.rows.includes(anchor)) {
        const y=anchor.y-offset
        if (Math.abs(this.box.scrollTop-y)>1) this.set(y)
      } else this.set(0)
    } else {
      const end=this.end()
      // A single long final message may add dozens of paragraphs. Never race
      // through multiple screens to get to the last line.
      if (!instant && end-this.box.scrollTop > h*.65) {
        this.set(this.rows.at(-2)?.y ?? end)
        if (!reduce) this.rail.animate([{opacity:.08},{opacity:1}],{duration:720,easing:'ease-out'})
      }
      this.glide(end,instant)
    }
    this.paint()
  }
  set(y) {
    this.box.scrollTop=y
    this.last=this.box.scrollTop
  }
  glide(y,instant=false) {
    const from=this.box.scrollTop
    if (instant || reduce || Math.abs(y-from)<2) {
      this.to=null
      this.set(y)
      this.paint()
      return
    }
    const distance=Math.abs(y-from)
    this.to={from,y,start:clock(),duration:Math.min(.98,.56+distance/950)}
  }
  step(delta) {
    if (!this.rows.length) return
    const index=delta>0 ? this.rows.length-1 : Math.max(0,(this.to?.index ?? this.focus)-1)
    this.flow.mode(false,clock())
    this.flow.held=index<this.rows.length-1
    this.glide(this.flow.held ? this.rows[index].y : this.end())
    if (this.to) this.to.index=index
  }
  tick(now) {
    if (!this.to) return
    const {from,y,start,duration}=this.to
    const t=clamp((now-start)/duration)
    this.set(mix(from,y,t*t*(3-2*t)))
    if (t===1) this.to=null
    this.paint()
  }
  paint() {
    const rows=this.rows
    if (!rows.length) return
    const y=this.box.scrollTop
    this.last=y
    let lo=0, hi=rows.length-1
    while (lo<hi) {
      const mid=(lo+hi)>>1
      if (rows[mid].y<y) lo=mid+1
      else hi=mid
    }
    const before=rows[lo-1], after=rows[lo]
    const at=lo===0 ? 0 : lo-1+clamp((y-before.y)/(after.y-before.y))
    this.focus=Math.round(at)
    const near=rows.slice(Math.max(0,lo-9),lo+9)
    for (const row of this.near) {
      if (!near.includes(row)) row.el.style.opacity=''
    }
    this.near=near
    // Never rescale rendered glyphs while scrolling. Both luminance curves
    // have zero slope at the focal line, so there is no snap as it passes.
    for (let i=Math.max(0,lo-9);i<Math.min(rows.length,lo+9);i++) {
      const distance=(i-at)**2
      const light=.24+.23*Math.exp(-.16*distance)+.53*Math.exp(-1.68*distance)
      // Fade complete lines. A screen-sized WebKit mask forced an expensive
      // repaint at the beginning and end of every view transition.
      const dy=rows[i].y-y
      const edge=Math.min(this.above+dy,this.below-dy)
      rows[i].el.style.opacity=(light*s(0,this.feather,edge)).toFixed(3)
    }
  }
}
