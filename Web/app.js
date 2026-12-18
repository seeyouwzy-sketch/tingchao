'use strict'
const q=s=>document.querySelector(s)
const clock=()=>performance.now()/1000
const caption=q('#caption'), state=q('#state'), latest=q('#latest'), mode=q('#mode')
const send=(action,value=null)=>window.webkit?.messageHandlers?.tide?.postMessage({action,value})
let interaction=clock(), ducked=false, blend=0, rest=0, waterAt=0, shown=null, noticeTimer
let complete=false, ambientEntry=false
const flow=new Flow()
const reader=new Reader(q('#reader'),q('#rail'),flow)

function active() { interaction=clock() }
function openView(free) {
  active()
  if (flow.held) reader.glide(reader.end())
  flow.mode(free,clock())
}
function switchView() { openView(!flow.view(clock()).free) }
function displayLine(line) {
  if (shown===line) return
  shown=line
  const old=caption.lastElementChild
  if (old) {
    if (reduce || !line) old.remove()
    else {
      old.style.animationDelay=''
      old.className='outgoing'
      old.addEventListener('animationend',()=>old.remove(),{once:true})
    }
  }
  if (line) {
    const span=document.createElement('span')
    setLineText(span,line.text)
    if (old && !reduce) span.style.animationDelay='.36s'
    caption.append(span)
  }
}
function draw(now) {
  if (complete) return
  flow.tick(now)
  reader.sync()
  reader.tick(now)
  const view=flow.view(now)
  const wanted=view.free?'free':'lines'
  if (stage.dataset.view!==wanted) {
    stage.dataset.view=wanted
    if (!reduce) state.animate([{opacity:0},{opacity:0,offset:.5},{opacity:1}],{duration:1380})
  }
  const finished=!!flow.end
  if (finished!==ducked) {
    ducked=finished
    send('duck',ducked)
  }
  if (state.lastElementChild.textContent!==flow.status) state.lastElementChild.textContent=flow.status
  displayLine(flow.lines.at(-1))
  const setFlag=(name,value)=>{
    if (stage.dataset[name]!==String(value)) stage.dataset[name]=value
  }
  setFlag('done',finished)
  setFlag('rest',view.rest)
  setFlag('empty',!flow.lines.length)
  setFlag('quiet',now-interaction>2.65)
  if (latest.hidden===flow.held) latest.hidden=!flow.held
  const hideMode=!flow.lines.length || flow.held
  if (mode.hidden!==hideMode) mode.hidden=hideMode
  const action=view.free?'逐行':'放空'
  if (mode.textContent!==action) {
    mode.textContent=action
    mode.title=view.free?'逐行阅读   ←':'放空   →'
  }
}
function frame(stamp) {
  const now=clock()
  draw(now)
  const dt=clamp((stamp-waterAt)/1000,0,.08)
  waterAt=stamp
  const toward=(a,b,speed)=>reduce ? Number(b) : a+clamp(Number(b)-a,-dt/speed,dt/speed)
  // Keep the old composition until the Moon has faded. A completion from
  // reading mode should not swing it from the margin to the centre.
  if (!complete || reduce || dawn>=.4) {
    blend=toward(blend,stage.dataset.view==='free',complete ? .85 : 1.45)
  }
  rest=toward(rest,stage.dataset.rest==='true',2.8)
  paintWater(stamp,s(0,1,blend),rest)
  requestAnimationFrame(frame)
}
window.tide=(type,value)=>{
  if (type==='batch') {
    const now=clock()
    const changed=complete!==value.complete
    complete=value.complete
    stage.dataset.complete=complete
    if (complete) {
      // Freeze the old text as it fades. Never scroll through a finished answer.
      stage.dataset.view='free'
      stage.dataset.rest='true'
      stage.dataset.quiet='true'
      reader.to=null
      if (!ducked) { ducked=true; send('duck',true) }
      if (!stage.dataset.ready) {
        blend=rest=1
        stage.dataset.ready='true'
        requestAnimationFrame(frame)
      }
      return
    }
    flow.ingest({...value, ambient:ambientEntry},now)
    ambientEntry=false
    reader.sync(changed || value.initial || value.events.some(e=>e.kind==='start'))
    if (value.initial) {
      if (!stage.dataset.ready) {
        stage.dataset.ready='true'
        requestAnimationFrame(frame)
      }
      interaction=now-(flow.ambient ? 3 : 0)
      rest=+flow.view(now).rest
      blend=+flow.view(now).free
      stage.dataset.view=blend?'free':'lines'
    }
    draw(now)
  } else if (type==='level') receiveWave(value)
  else if (type==='theme') setSceneTheme(value)
  else if (type==='setup') {reduce=reduce || value.motion; ambientEntry=value.ambient}
  else if (type==='notice') {
    const el=q('#notice')
    el.textContent=value
    el.classList.add('active')
    clearTimeout(noticeTimer)
    noticeTimer=setTimeout(()=>el.classList.remove('active'),3200)
  }
}
q('#exit').onclick=()=>send('back')
latest.onclick=()=>reader.step(1)
mode.onclick=switchView
reader.box.onclick=()=>{
  if (flow.held) return
  switchView()
}
document.addEventListener('keydown',e=>{
  if (e.metaKey || e.altKey || e.ctrlKey) return
  if (complete && e.key!=='Escape') return
  active()
  switch (e.key) {
    case 'Escape': send('back'); break
    case 'ArrowLeft': openView(false); break
    case 'ArrowRight': openView(true); break
    case 'ArrowUp': reader.step(-1); break
    case 'ArrowDown': case 'End': reader.step(1); break
    default: return
  }
  e.preventDefault()
})
for (const event of ['mousemove','mousedown']) window.addEventListener(event,active)
