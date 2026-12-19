'use strict'
const $=sel=>document.querySelector(sel), $$=sel=>[...document.querySelectorAll(sel)]
const body=document.body, modal=$('#info'), soundBtn=$('#sound'), surf=$('#surf')
const leave=$('#leave'), demo=$('#demo'), relax=$('#relax'), copy=$('.copy')
const slider=$('#timeline'), toggle=$('#pauseDemo'), story=$('.story')
const duration=Number(slider.max), ticksPerSecond=1/Number(slider.step)
const ending={fade:11.55,sunrise:11.75,complete:13.95}
let page='home', lastFocus=null, hideTimer, noticeTimer
let playing=false, time=0, last=0, seaTime=0, seaFrame=0, animation=null, gain=0, fade=0
// The Mac reader samples this clock. Seeking and pausing must also move its clock.
const clock=()=>time
function notice(message){
  $('.toast').textContent=message
  clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>$('.toast').textContent='',3200)
}
function showPane(key) {
  const section=$('[data-pane='+key+']')
  $('#panelTitle').textContent=section.dataset.title
  for (const el of $$('[data-pane]')) el.hidden=el!==section
  if(!modal.open)modal.showModal()
  $('#dismiss').focus()
  modal.scrollTop=0
}
for (const button of $$('[data-open]')) button.onclick=()=>showPane(button.dataset.open)
// Mac browsers may report “Intel” in the legacy UA on both kinds of Mac.
// Only use an explicit architecture hint on macOS. Otherwise let the visitor choose.
async function macEdition(data) {
  if(!data || data.mobile || data.platform!=='macOS' || !data.getHighEntropyValues)return null
  try{
    const {architecture,bitness}=await data.getHighEntropyValues(['architecture','bitness'])
    if(bitness && bitness!=='64')return null
    if(architecture==='arm' || architecture==='arm64')return 'arm64'
    if(architecture==='x86' || architecture==='x86_64')return 'x86_64'
  }catch{}
  return null
}
const mac=$('#mac')
// A portrait monitor is still a Mac. iPadOS can use a desktop Safari UA.
const handheld=navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
if(handheld){
  mac.hidden=true
  demo.classList.add('primary')
  const copySite=$('#copySite')
  copySite.hidden=false
  copySite.onclick=async()=>{
    const url=$('link[rel=canonical]').href
    try{
      await navigator.clipboard.writeText(url)
      notice('已复制官网地址，可在 Mac 上粘贴打开')
    }catch{
      const address=$('#siteAddress')
      address.value=url
      showPane('address')
      address.focus()
      address.select()
    }
  }
}
mac.onclick=e=>{
  if(mac.hasAttribute('download')){
    notice('若下载未开始，可在「版本与校验」中手动选择。')
    return
  }
  e.preventDefault()
  showPane('get')
}
if(!handheld)macEdition(navigator.userAgentData).then(cpu=>{
  if(!cpu)return
  const link=$('[data-cpu='+cpu+']')
  mac.href=link.href
  mac.download=''
  mac.removeAttribute('aria-haspopup')
  mac.title='下载 '+(cpu==='arm64'?'Apple 芯片':'Intel')+' 版'
})
$('#dismiss').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal) modal.close()}
modal.addEventListener('close',()=>{last=0;redraw()})
for(const choice of $$('[data-sky]')){
  choice.onclick=()=>{
    if(body.dataset.theme===choice.dataset.sky)return
    body.dataset.theme=choice.dataset.sky
    for(const other of $$('[data-sky]'))other.setAttribute('aria-pressed',other===choice)
    setSceneTheme(choice.dataset.sky)
    seaFrame=0
    redraw()
  }
}
function setSound(on){
  const text=on?'关闭海浪声':'播放海浪声'
  soundBtn.title=text
  soundBtn.setAttribute('aria-label',text)
  soundBtn.setAttribute('aria-pressed',on)
  cancelAnimationFrame(fade)
  const at=performance.now(), from=gain
  function ramp(now){
    gain=mix(from,on ? .38 : 0,s(0,on?1050:400,now-at))
    surf.volume=gain
    if(now-at<(on?1050:400))fade=requestAnimationFrame(ramp)
    else if(!on)surf.pause()
  }
  fade=requestAnimationFrame(ramp)
}
soundBtn.onclick=async()=>{
  if(soundBtn.getAttribute('aria-pressed')==='true'){setSound(false);return}
  surf.volume=gain
  try{await surf.play();setSound(true)}catch{notice('海浪声加载失败，请稍后重试')}
}
function active(){
  body.classList.remove('quiet')
  clearTimeout(hideTimer)
  if(page==='relax')hideTimer=setTimeout(()=>body.classList.add('quiet'),2400)
}
function openScene(next){
  if(next===page)return
  if(page==='home')lastFocus=document.activeElement
  page=body.dataset.page=next
  const home=page==='home'
  for (const el of [$('.intro'),$('nav'),$('footer')])el.inert=!home
  leave.hidden=home
  story.hidden=page!=='demo'
  time=0
  playing=!story.hidden
  dawn=0
  body.classList.remove('sunrise')
  if(playing){
    if(!reader.rows.length)reader.sync(true)
    else reader.layout()
    updateDemo()
  }
  if(home){lastFocus?.focus({preventScroll:true});lastFocus=null}
  else leave.focus({preventScroll:true})
  last=seaFrame=0
  active()
  redraw()
}
demo.onclick=()=>openScene('demo')
relax.onclick=()=>openScene('relax')
leave.onclick=()=>openScene('home')
window.addEventListener('pointermove',active,{passive:true})
window.addEventListener('pointerdown',active,{passive:true})
$('#site').addEventListener('click',e=>{if(page==='relax'&&!e.target.closest('button'))openScene('home')})
document.addEventListener('keydown',e=>{
  if(modal.open)return
  if(e.key==='Escape')openScene('home')
  else if(page==='demo'&&e.code==='Space'&&!e.target.closest('button,input')){e.preventDefault();toggle.click()}
  else if(page==='relax')active()
})
// Standalone example with synthetic orders. Keep release notes and real chats out of the demo.
const lines=[
  [0,'GET /orders 查 50 笔订单，跑了 51 条 SQL。'],
  [2.6,'序列化每笔订单时，都会单独查一次明细。'],
  [5.3,'我把查询移到循环外，按订单 ID 批量加载明细。'],
  [8.05,'现在一页只需 2 次查询。'],
  [9.85,'返回的 JSON 完全一致。']
].map(([start,text])=>({start,text}))

// Keep a single rail for the whole replay. Reader measures wrapped lines and
// owns scrolling, focus and edge luminance, exactly as it does in the app.
class DemoReader extends Reader {
  layout(){
    if(!this.rows.length || !this.box.clientHeight)return
    this.flow.held=false
    super.layout(true)
    // Fade whole lines just before they reach the horizon at 62.3%.
    this.feather=this.above/3
    this.index=-1
    this.sample(time)
  }
  sample(now){
    const index=lines.findLastIndex(line=>line.start<=now)
    const current=this.rows[index]
    if(index!==this.index || now<this.previous || reduce!==this.reduced){
      // Rebuild just the current glide on a seek. Never replay earlier moves.
      this.index=index
      this.reduced=reduce
      this.set(this.rows[Math.max(0,index-1)].y)
      this.glide(current.y)
      if(this.to)this.to.start=current.line.start
      for(const row of this.rows){
        const span=row.el.firstElementChild
        if(!row.arrival){
          row.arrival=span.animate([{opacity:0},{opacity:1}],{duration:920,easing:'ease-out',fill:'both'})
          row.arrival.pause()
        }
        row.arrival.currentTime=row.line.start>now?0:920
      }
    }
    this.tick(now)
    const elapsed=(now-current.line.start)*1000
    if(!reduce && (elapsed<920 || this.previous<current.line.start+.92))
      current.arrival.currentTime=Math.min(920,elapsed)
    this.previous=now
    return current.line.text
  }
}
const reader=new DemoReader($('#reader'),$('#rail'),{lines})
const spoken=$('.spoken'), counter=$('output')
function updateDemo(){
  const text=reader.sample(time)
  const message=time>=ending.complete?copy.textContent:time>=ending.fade?'':text
  if(spoken.textContent!==message)spoken.textContent=message
  reader.box.style.opacity=reduce?Number(time<ending.fade):1-s(ending.fade,ending.fade+.8,time)
  copy.style.opacity=reduce?Number(time>=ending.complete):s(ending.complete,ending.complete+.75,time)
  dawn=reduce?Number(time>=ending.complete-.4):clamp((time-ending.sunrise)/(ending.complete-ending.sunrise))
  body.classList.toggle('sunrise',time>=ending.sunrise+.75)
  const position=Math.round(time*ticksPerSecond)/ticksPerSecond
  if(slider.valueAsNumber!==position)slider.value=position
  const label=String(Math.floor(time)).padStart(2,'0')+' / '+duration
  if(counter.textContent!==label){
    counter.textContent=label
    slider.setAttribute('aria-valuetext',Math.floor(time)+' 秒，共 '+duration+' 秒')
  }
  const action=time>=duration?'repeat':playing?'pause':'play'
  if(toggle.dataset.action!==action){
    toggle.dataset.action=action
    toggle.setAttribute('aria-label',action==='repeat'?'重播':playing?'暂停':'播放')
    toggle.querySelector('use').setAttribute('href','#'+action)
  }
}
slider.oninput=()=>{time=Number(slider.value);if(time===duration)playing=false;last=seaFrame=0;updateDemo();redraw()}
toggle.onclick=()=>{
  if(time>=duration)time=0
  playing=!playing
  last=seaFrame=0
  updateDemo()
  redraw()
}
function frame(stamp){
  animation=null
  if(document.hidden||modal.open)return
  const elapsed=last?stamp-last:0
  last=stamp
  const dt=clamp(elapsed/1000,0,.2)
  const animate=page!=='demo'||playing
  if(animate)seaTime+=dt
  if(page==='demo'&&playing){
    time=Math.min(duration,time+dt)
    if(time>=duration)playing=false
    updateDemo()
  }
  // Up to 60 Hz while the skies blend. Return to the lower power budget at rest.
  const interval=changingSky()?15:1000/32
  if(gl&&!stage.classList.contains('still')&&(!seaFrame||stamp-seaFrame>=interval||!animate)){
    seaFrame=stamp
    const swell=.38+.09*Math.sin(seaTime*.69)+.04*Math.cos(seaTime*1.42)
    renderSea(seaTime,swell,1,0,.08)
  }
  if(playing||(!reduce&&animate&&gl&&!stage.classList.contains('still')))redraw()
}
function redraw(){if(animation===null&&!document.hidden)animation=requestAnimationFrame(frame)}
// WebKit can initialise the canvas at 300 × 150 before the styles arrive.
// Recheck the actual content box after load and whenever the viewport changes.
function resizeScene(){sizeWater();last=seaFrame=0;redraw()}
window.addEventListener('load',resizeScene,{once:true})
window.addEventListener('resize',resizeScene)
new ResizeObserver(resizeScene).observe(cv)
document.addEventListener('visibilitychange',()=>{
  last=seaFrame=0
  if(document.hidden){
    cancelAnimationFrame(animation);animation=null
    if(!surf.paused){surf.pause();setSound(false)}
  }else redraw()
})
const motionPref=matchMedia('(prefers-reduced-motion:reduce)')
motionPref.addEventListener('change',()=>{
  reduce=motionPref.matches
  if(page==='demo')updateDemo()
  seaFrame=0
  redraw()
})
cv.addEventListener('webglcontextrestored',()=>{seaFrame=0;redraw()})
redraw()
// Start after the first sea frame. Defer the download on metered connections.
const connection=navigator.connection
if(gl && !connection?.saveData && !['slow-2g','2g'].includes(connection?.effectiveType))
  requestAnimationFrame(prepareGalaxy)
