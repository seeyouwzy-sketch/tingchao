'use strict'
const clamp=(a,m=0,M=1)=>Math.max(m,Math.min(M,a))
const mix=(a,b,v)=>a+(b-a)*v
function s(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const stage=document.querySelector('#scene')
const cv=document.querySelector('#water')
const horizon=stage.classList.contains('horizon')
let reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
const oceanMotion=new HorizonMotion(), glintMotion=new WaveMotion(21)
let glintLevel=0, waterLift=0
window.waveLevel=0
function receiveWave([swell,beat,glints,lift=0]){
  window.waveLevel=swell
  oceanMotion.receive(swell,beat)
  glintLevel=glints
  waterLift=clamp(lift,0,.05)
}
let gl,locations={},dawn=0,lastFrame=null,lastStill='',rainStep=-1

function sizeWater(){
  const maxPixels=horizon?1850000:3250000
  const scale=Math.min(devicePixelRatio||1,1.55,Math.sqrt(maxPixels/Math.max(1,innerWidth*innerHeight)))
  cv.width=Math.max(1,Math.round(innerWidth*scale))
  cv.height=Math.max(1,Math.round(innerHeight*scale))
  gl?.viewport(0,0,cv.width,cv.height)
  lastStill=''
}
function setupOcean(){
  const context=cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power'})
  if(!context)throw Error('WebGL 2 unavailable')
  const program=context.createProgram()
  function compile(type,source){
    const shader=context.createShader(type)
    context.shaderSource(shader,source)
    context.compileShader(shader)
    if(!context.getShaderParameter(shader,context.COMPILE_STATUS))throw Error(context.getShaderInfoLog(shader))
    context.attachShader(program,shader)
    context.deleteShader(shader)
  }
  compile(context.VERTEX_SHADER,seaVertex)
  compile(context.FRAGMENT_SHADER,seaFragment)
  context.linkProgram(program)
  if(!context.getProgramParameter(program,context.LINK_STATUS))throw Error(context.getProgramInfoLog(program))
  context.useProgram(program)
  const data=new Uint8Array(512*512*4)
  let x=0x341c4663
  for(let i=0;i<data.length;i++){
    x^=x<<13; x^=x>>>17; x^=x<<5
    data[i]=x&255
  }
  context.bindTexture(context.TEXTURE_2D,context.createTexture())
  context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MIN_FILTER,context.LINEAR)
  context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MAG_FILTER,context.LINEAR)
  context.texImage2D(context.TEXTURE_2D,0,context.RGBA,512,512,0,context.RGBA,context.UNSIGNED_BYTE,data)
  for(const name of ['seconds','space','resolution','energy','accents','seaLift','sunrise','coastView','calm','weather','orbit','illumination','panorama','themeMix','chartSize','meteorPath','meteorState'])
    locations[name]=context.getUniformLocation(program,name)
  gl=context
  gl.uniform1f(locations.coastView,Number(horizon))
  sizeWater()
}
function startOcean(){
  try { setupOcean() } catch(e) {
    window.oceanError=e.message
    console.warn(e.message)
    gl=null
  }
}
cv.addEventListener('webglcontextlost',e=>{
  e.preventDefault();gl=null;chartTexture=null;chartReady=chartPending=false;themeMix=0;lastThemeTime=null;delete stage.dataset.ocean
})
cv.addEventListener('webglcontextrestored',()=>{startOcean();setSceneTheme(world.theme)})
window.addEventListener('resize',sizeWater)
startOcean()

const world=window.tideWorld||{origin:performance.timeOrigin/1000,phase:0,offset:25}
const activeMeteor=meteorClock(world.origin)
setSceneTheme(world.theme)
function renderSea(sec,e,m,away,beat=0,glints=0){
  // On a cold Galaxy launch hold the first frame until its map is ready.
  // A live theme switch keeps drawing the outgoing scene during decoding.
  if(!gl || (lastThemeTime===null && world.theme==='galaxy' && chartPending))return
  const elapsed=reduce?0:sec-world.origin
  const t=elapsed+world.offset
  const weights=skyWeights(elapsed+world.phase)
  const amount=themeAmount(sec)
  gl.uniform1f(locations.themeMix,amount)
  gl.uniform1f(locations.chartSize,chartWidth)
  const meteor=amount>0 && !reduce && activeMeteor(elapsed)
  if(meteor){
    gl.uniform4f(locations.meteorPath,meteor.x,meteor.y,meteor.dx,meteor.dy)
    gl.uniform4f(locations.meteorState,elapsed-meteor.at,meteor.flight,meteor.afterglow,meteor.light)
  }else gl.uniform4f(locations.meteorState,0,0,0,0)
  for(let i=1;i<4;i++)weights[i]*=1-amount
  const rain=Math.round(weights[3]*32)
  if(!horizon && rainStep!==rain) {
    rainStep=rain
    send('rain',rain/32)
  }
  gl.uniform2f(locations.resolution,cv.width,cv.height)
  gl.uniform1f(locations.seconds,t)
  gl.uniform1f(locations.energy,reduce ? .38 : e)
  gl.uniform2f(locations.accents,reduce ? 0 : beat,reduce ? 0 : glints)
  gl.uniform1f(locations.seaLift,reduce ? 0 : waterLift)
  gl.uniform1f(locations.space,m)
  gl.uniform1f(locations.calm,away)
  gl.uniform1f(locations.sunrise,s(0,1,dawn))
  const [c,sn,x,y,light,depth]=skyMotion(reduce ? world.origin : sec)
  gl.uniform4f(locations.orbit,c,sn,x,y)
  gl.uniform2f(locations.illumination,light,depth)
  gl.uniform4fv(locations.weather,weights)
  gl.drawArrays(gl.TRIANGLES,0,3)
  if(!stage.dataset.ocean)stage.dataset.ocean='true'
}
function paintWater(stamp,m,away){
  const dt=lastFrame===null?0:clamp((stamp-lastFrame)/1000,0,.08)
  const target=Number(stage.dataset.complete==='true')
  dawn=(reduce||lastFrame===null)?target:dawn+clamp(target-dawn,-dt/2.2,dt/2.2)
  lastFrame=stamp
  if(reduce){
    const key=[cv.width,cv.height,m,away,dawn].join(',')
    if(lastStill===key)return
    lastStill=key
  }
  oceanMotion.step(stamp)
  renderSea(waveTime(performance.timeOrigin,stamp),oceanMotion.amplitude,m,away,
            oceanMotion.beat,glintMotion.step(stamp,glintLevel))
}
function paintSky(stamp){
  paintWater(stamp,1,1)
  if(!stage.dataset.ready)stage.dataset.ready='true'
  if(!reduce)requestAnimationFrame(paintSky)
}
if(horizon){
  requestAnimationFrame(paintSky)
  if(reduce){
    window.addEventListener('resize',()=>requestAnimationFrame(paintSky))
    new MutationObserver(()=>requestAnimationFrame(paintSky)).observe(stage,{attributes:true,attributeFilter:['data-complete']})
  }
}
