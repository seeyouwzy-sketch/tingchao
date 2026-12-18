'use strict'

// Take a sample from the sound meter, then follow it at display cadence.
// The exact damped solution preserves velocity at each new input, even if
// the player loops, changes track, or a meter update is late.
class WaveMotion {
  constructor(response=12) {
    this.response = response
    this.previous = null
    this.amplitude = 0
    this.velocity = 0
  }
  step(stamp, sample) {
    const elapsed = this.previous === null ? 0 : (stamp - this.previous)/1000
    const dt = Math.max(0,Math.min(elapsed,.05))
    this.previous = stamp
    const target = Math.min(1,Math.max(0,sample))
    const w = this.response
    const dist = this.amplitude-target
    const slope = this.velocity+w*dist
    const decay = Math.exp(-w*dt)
    this.amplitude = target+(dist+slope*dt)*decay
    this.velocity = (this.velocity-w*slope*dt)*decay
    return this.amplitude
  }
}

// Barbeat already smooths its levels and holds a bass hit as it decays.
// React to the rising edge once per audio update, never once per display
// frame. The two dampers only bridge the gaps between the 30 Hz samples.
class HorizonMotion {
  constructor() {
    this.loudness = new WaveMotion(60)
    this.pulse = new WaveMotion(80)
    this.level = this.previousBeat = this.beatTarget = 0
  }
  receive(level, beat) {
    this.level = level
    const rise = Math.max(0,beat-this.previousBeat)
    this.previousBeat = beat
    this.beatTarget = Math.min(1,beat+0.9*rise)
  }
  step(stamp) {
    this.loudness.step(stamp,this.level)
    this.pulse.step(stamp,this.beatTarget)
  }
  get amplitude() { return this.loudness.amplitude }
  get beat() { return this.pulse.amplitude }
}

// Both windows sample one continuous timeline. Neither player.currentTime
// nor a wrapping cycle is used as the animation clock.
function waveTime(origin, stamp) {
  return (origin+stamp)/1000
}

// Hold each sky for a while, then blend into the adjacent sky. No hard cuts.
function skyWeights(time){
  const banks=[[.18,0,0,0],[1,0,0,0],[.28,.88,0,0],[.06,0,.87,0],[.03,0,.26,.84]]
  const index=Math.floor(time/120)
  const a=banks[((index%5)+5)%5], b=banks[((index+1)%5+5)%5]
  let x=Math.min(1,Math.max(0,(time-index*120-68)/52))
  x=x*x*(3-2*x)
  return a.map((v,i)=>v+(b[i]-v)*x)
}

// Keep the planetarium clock separate from the audio, weather and completion.
// Reduce in double precision before handing sine/cosine pairs to the GPU.
const skyDay = 120 * 60
// Mean lunar phase anchored to the 2026-12 new moon (UTC).
// https://eclipse.gsfc.nasa.gov/phase/phases2001.html
const newMoon = Date.UTC(2026,11,9,0,52)/1000
const synodicMonth = 29.530588 * 86400
function skyMotion(seconds) {
  const since = seconds - newMoon
  const turn = (period) => 2*Math.PI*((since % period) / period)
  const stars = turn(skyDay)
  // An eastward lunar orbit lags the apparent motion of the stellar field.
  // The path is framed for this bay, not a local ephemeris.
  const moon = stars - turn(skyDay * 27.322)
  const phase = turn(synodicMonth)
  return [Math.cos(stars),Math.sin(stars),Math.sin(moon),Math.cos(moon),
          Math.sin(phase),-Math.cos(phase)]
}

// Each window gets the same start time, including displays added mid-flight.
// Advance by events, never frames, so a sleeping display can catch up.
function* meteorFlights(origin) {
  let state=Math.round(origin*1000)>>>0 || 1
  function random(){
    state^=state<<13
    state^=state>>>17
    state^=state<<5
    return (state>>>0)/4294967296
  }
  let start=0
  for(;;){
    start+=60+random()*120
    const draw=random()
    const count=draw<.004 ? 3 : draw<.02 ? 2 : 1
    const bright=draw>=.02 && draw<.15
    const sign=random()<.5 ? -1 : 1
    const slope=.31+.29*random()
    let at=start
    for(let i=0;i<count;i++){
      const flight=(bright ? .98 : .61)+random()*.28
      const length=(bright ? .47 : .32)+random()*.12
      const afterglow=bright ? 2.4 : .48
      yield {
        at,flight,afterglow,end:at+flight+afterglow,
        x:.30+random()*.40, y:.047+random()*.128,
        dx:sign*length, dy:length*(slope+.055*random()),
        light:(bright ? 1.16 : .63)+random()*.23
      }
      at+=flight+afterglow+.16+.88*random()
    }
  }
}
function meteorClock(origin){
  let flights=meteorFlights(origin), next=flights.next().value
  return elapsed=>{
    while(elapsed>=next.end)next=flights.next().value
    return elapsed>=next.at ? next : null
  }
}

if(typeof module!=='undefined') {
  module.exports={WaveMotion,HorizonMotion,waveTime,skyWeights,skyDay,newMoon,synodicMonth,skyMotion,meteorFlights,meteorClock}
}
