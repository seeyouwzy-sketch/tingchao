'use strict'
// Preserve Chinese word boundaries as well as punctuation in long subtitles.
const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN',{granularity:'word'}) : null
function wordBoundaries(text) {
  if (!words) return null
  const ends=new Set()
  let pos=0
  for(const part of words.segment(text)) {
    pos+=Array.from(part.segment).length
    ends.add(pos)
  }
  return ends
}
// A subtitle can wrap again after the sentence has been split, especially
// on a portrait monitor. Keep multi-character Chinese words together and
// leave other text to the browser's line breaking and overflow rules.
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
// Keep each thought together. Only break long sentences, favouring a pause over a fixed character count.
function splitReply(text) {
  const clean = text
    .replace(/<oai-mem-citation>[\s\S]*/g,'')
    .replace(/^[ \t]*::[a-z][\w-]*\{[^\n]*\}[ \t]*$/gmi,'')
    .replace(/^\s*[\uE000-\uF8FF].+$/gm,'')
    .replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g,'\n')
    .replace(/!?\[([^\]]+)\]\([^\n]+?\)/g,'$1')
    .replace(/[*#\x60_~]+/g,'').replace(/^\s*[-•>]\s*/gm,'')
  const out = []
  for (const paragraph of clean.split(/\n+/)) {
    const sentences = paragraph.trim().replace(/\s+/g,' ').match(/[^。；！？]+[。；！？]*[”’」』）]*/gu) || []
    for (const sentence of sentences) {
      const chars = Array.from(sentence.trim())
      const width = [0]
      for (const c of chars) width.push(width.at(-1) + (c.charCodeAt(0) < 128 ? .54 : 1))
      const ends=width.at(-1)>30 ? wordBoundaries(sentence.trim()) : null
      let start = 0
      while (width.at(-1) - width[start] > 30) {
        const ideal = Math.min(23, (width.at(-1) - width[start]) / 2)
        let best = start+1, score = Infinity
        for (let i=start+1; i<chars.length && width[i]-width[start]<=29; i++) {
          const len = width[i]-width[start]
          if (len<7 || width.at(-1)-width[i]<7) continue
          const before=chars[i-1], after=chars[i]
          const pause = /[，、：,；]/u.test(before) ? 10 : /\s/u.test(before) ? 4 : 0
          const splitWord = /[a-z\d]/i.test(before) && /[a-z\d]/i.test(after)
          const awkward = /[，、：。；！？,.)」”）]/u.test(after) || /[“「（(]/u.test(before) || splitWord
          const cost = Math.abs(len-ideal) - pause + (awkward ? 30 : 0) + (ends && !ends.has(i) ? 7 : 0)
          if (cost < score) { best=i; score=cost }
        }
        out.push(chars.slice(start,best).join('').trim())
        start = best
      }
      out.push(chars.slice(start).join('').trim())
    }
  }
  return out.filter(Boolean)
}

class Flow {
  constructor() { this.reset(0) }
  reset(now) {
    this.lines = []
    this.pending = []
    this.next = 0
    this.last = this.interaction = now
    this.requested = this.held = this.running = false
    this.ambient = false
    this.firstAfterRest = null
    this.end = ''
    this.finalizing = false
  }
  get status() {
    return this.end || (this.finalizing ? '正在收尾' : this.running ? (this.lines.length ? '进行中' : '等待回复') : '等待消息')
  }
  view(now) {
    const idle = Math.max(0, now-Math.max(this.last,this.interaction))
    const free = !this.held && (this.requested || !this.lines.length || this.ambient)
    return { free, rest: free && idle >= (this.requested ? 6 : 12) }
  }
  mode(free,now) {
    this.held = false
    this.requested = free
    this.ambient = false
    this.firstAfterRest = null
    this.interaction = now
  }
  add(text, fresh) {
    this.lines.push({ text, fresh })
    if (this.lines.length > 320) this.lines.shift()
  }
  ingest(batch,now) {
    if (batch.initial) this.reset(now)
    for (const item of batch.events) {
      if (item.kind === 'start') {
        const preference = this.requested
        this.reset(now)
        this.requested = preference
        this.running = true
      } else if (item.kind === 'done' || item.kind === 'stop') {
        this.end = item.kind === 'done' ? '已完成' : '已停止'
        this.running = false
      } else if (item.kind === 'progress' || item.kind === 'answer') {
        const lines = splitReply(item.text).slice(-320)
        if (item.kind === 'answer') {
          this.running = false
          this.finalizing = true
        } else this.running = true
        if (batch.initial) {
          for (const line of lines) this.add(line,false)
          this.last = now
        } else this.pending.push(...lines)
      }
    }
    // On automatic entry the user has already had time to read the last
    // paragraph. Keep it in history and start with just the last subtitle.
    if (batch.initial && batch.ambient && this.running) {
      this.ambient = true
      this.last = this.interaction = now - 12
    }
    // Keep full text available for review without replaying a backlog for minutes.
    if (this.pending.length > 9) {
      for (const line of this.pending.splice(0,this.pending.length-4)) this.add(line,false)
      this.next = now
    }
    this.tick(now)
  }
  tick(now) {
    if (this.running && !this.held && !this.requested && !this.pending.length &&
        now - Math.max(this.last,this.interaction) >= 10) {
      this.ambient = true
      this.firstAfterRest = null
    }
    if (this.pending.length && now >= this.next) {
      // One update in a long pause stays on the horizon. A sustained reply opens the reader.
      if (this.ambient) {
        if (this.firstAfterRest !== null && now-this.firstAfterRest < 7) this.ambient = false
        this.firstAfterRest = now
      }
      const text = this.pending.shift()
      this.add(text,true)
      this.last = now
      this.next = now + Math.min(3.25,1.4 + Array.from(text).length*.068)
    }
  }
}
if(typeof module !== 'undefined') module.exports={Flow,splitReply}
