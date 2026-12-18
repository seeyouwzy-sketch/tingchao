const assert=require('node:assert/strict')
const {WaveMotion,HorizonMotion,waveTime}=require('../Web/motion.js')
function cycle(hz) {
  const motion=new WaveMotion()
  const result=[]
  let jump=0, previous=0
  for (let i=0;i<=hz*2;i++) {
    // The end of the piano piece is quiet and the next attack arrives at 1s.
    const level=motion.step(1000*i/hz,i>hz ? 1 : 0)
    assert(level>=previous && level<=1)
    jump=Math.max(jump,level-previous)
    previous=level
    result.push(level)
  }
  assert(previous>.999 && jump<4.5/hz)
  return result
}
const slow=cycle(30), normal=cycle(60), fast=cycle(120)
slow.forEach((x,i)=>assert(Math.abs(x-normal[i*2])<1e-9 && Math.abs(x-fast[i*4])<1e-9))
const a=1700000000000
assert.equal(waveTime(a,70000),waveTime(a+3000,67000))
assert(waveTime(a,69050)>waveTime(a,69030))
const wave=new WaveMotion()
wave.step(100,0)
assert(wave.step(10100,1)<.15)
console.log("OK: continuous clock, two displays, 30/60/120 Hz envelope, silent-to-loud attack, dropped frames")
const {skyWeights}=require('../Web/motion.js')
for(let t=-600;t<1200;t+=.25){
  const a=skyWeights(t),b=skyWeights(t+1/60)
  assert(a.every((v,i)=>v>=0 && v<=1 && Math.abs(v-b[i])<.0006))
  assert.deepEqual(a,skyWeights(t+600))
}
console.log('OK: seamless weather at every boundary, including wraparound')

const {skyDay,newMoon,synodicMonth,skyMotion}=require('../Web/motion.js')
const close=(a,b,tolerance=1e-8)=>assert(Math.abs(a-b)<tolerance,a+' != '+b)
function bearings(t) {
  const [c,s,x,y,l,d]=skyMotion(t)
  close(c*c+s*s,1);close(x*x+y*y,1);close(l*l+d*d,1)
  return [Math.atan2(s,c),Math.atan2(x,y),Math.atan2(l,-d)]
}
assert.equal(skyDay,7200)
const [angle,moonAngle]=bearings(newMoon+60)
close(180*angle/Math.PI,3)
close(moonAngle/angle,1-1/27.322)
close(bearings(newMoon+skyDay)[0],0)
close(bearings(newMoon+skyDay)[1],-2*Math.PI/27.322)
close(skyMotion(newMoon)[5],-1)
close(skyMotion(newMoon+synodicMonth/2)[5],1)
close(skyMotion(newMoon+synodicMonth/4)[4],1)
close(skyMotion(newMoon+3*synodicMonth/4)[4],-1)
for(const boundary of [newMoon-skyDay,newMoon,newMoon+skyDay,newMoon+27.322*skyDay,newMoon+synodicMonth]){
  const prev=skyMotion(boundary-1/60), next=skyMotion(boundary+1/60)
  prev.forEach((n,i)=>close(n,next[i],.00003))
}
const t=Date.UTC(2026,11,15,2,30)
for(let i=1;i<=9;i++){
  const loadDelay=i*1603
  assert.deepEqual(skyMotion(waveTime(t+loadDelay,60000-loadDelay)),skyMotion(waveTime(t,60000)))
}
console.log("OK: accelerated stellar day, orbital lag, lunar phases, wrap boundaries and nine display clocks")

const {meteorFlights,meteorClock}=require('../Web/motion.js')
const origin=t/1000
const flights=meteorFlights(origin)
const primary=meteorClock(origin)
let first=0,prev=null,count=0
const groups=[0,0,0,0]
for(let i=0;i<10000;i++){
  const m=flights.next().value
  if(!prev || m.at-prev.at>10){
    assert(m.at-first>=60 && m.at-first<=180)
    first=m.at
    count=1
    groups[m.light>1?1:0]++
  } else {
    assert(m.at>prev.end && m.at-prev.end<1.05)
    assert(Math.sign(prev.dx)===Math.sign(m.dx) && m.light<1 && prev.light<1)
    assert(++count<=3)
    groups[count]++
  }
  assert(m.x-.5*Math.abs(m.dx)>0 && m.x+.5*Math.abs(m.dx)<1)
  assert(m.y>0 && m.y+m.dy<.569 && m.dy>0)
  assert.equal(primary(m.at-.001),null)
  assert.deepEqual(primary(m.at),m)
  const mid=m.at+m.flight*.5
  if(i<9)assert.deepEqual(meteorClock(origin)(mid),primary(mid))
  assert.deepEqual(primary(m.at+m.flight+.1),m)
  assert.equal(primary(m.end),null)
  prev=m
}
assert(groups.every(n=>n>0))
console.log('OK: Galaxy meteor timing, two/three-flight groups, late displays and bounds')

// Submit the same 30 Hz samples to displays with different refresh rates.
// A low note should rise promptly, then sustain without repeated accents.
function horizonAt(hz) {
  const h=new HorizonMotion(), frames=[]
  h.step(0)
  for (let i=1;i<=hz;i++) {
    if ((i-1)%(hz/30)===0) {
      const on=i<=hz/2
      h.receive(on ? .8 : 0, on ? .45 : 0)
    }
    h.step(i*1000/hz)
    assert([h.amplitude,h.beat].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
    if(i===hz/30) {
      assert(h.amplitude>.45)
      assert(h.beat>.55)
    }
    if(i===hz/2) {
      close(h.amplitude,.8,1e-7)
      close(h.beat,.45,1e-7)
    }
    if(i%(hz/30)===0)frames.push([h.amplitude,h.beat])
  }
  assert(h.amplitude<.0001&&h.beat<.0001)
  return frames
}
const baseline=horizonAt(30)
for (const hz of [60,120]) {
  horizonAt(hz).forEach((frame,i)=>frame.forEach((v,j)=>close(v,baseline[i][j])))
}
const repeated=new HorizonMotion()
repeated.step(0)
for(let n=1;n<=360;n++) {
  if(n%2===1)repeated.receive(.5,n%30===1?1:0)
  repeated.step(n*1000/60)
  if(n%30===2)assert(repeated.beat>.7 && repeated.beat<=1)
  if(n%30===0)assert(repeated.beat<.001)
}
console.log('OK: horizon attack, sustain, repeated beats, release and 30/60/120 Hz agreement')
