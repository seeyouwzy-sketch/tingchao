// Optional browser checks. See Site/README.md for local setup.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { test } = require('node:test')
const url = 'http://127.0.0.1:8080/'

test('website themes and demo', { timeout: 45000 }, async t => {
  const browser = await chromium.launch({ channel: process.env.TIDE_BROWSER || undefined })
  t.after(() => browser.close())
  for (const reduce of [false, true]) {
    const page = await browser.newPage({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
    page.setDefaultTimeout(8000)
    const select = name => page.locator('[data-sky=' + name + ']').click()
    let requests = 0, release
    const pending = new Promise(resolve => { release = resolve })
    await page.route('**/scene/galaxy.jpg', async route => {
      requests++
      await pending
      await route.continue()
    })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => stage.dataset.ocean)
    await select('galaxy')
    if (!reduce) await page.waitForFunction(() => themeMix > 0 && !chartTexture)
    await select('moon')
    release()
    await page.waitForFunction(() => !!chartTexture && themeMix === 0)
    assert.equal(await page.evaluate(() => world.theme), 'moon')
    await select('galaxy')
    await page.waitForFunction(() => themeMix === 1 && chartFade === 1)
    await select('moon')
    await page.waitForFunction(() => themeMix === 0)
    assert.equal(requests, 1)
    assert.ok(await page.evaluate(() => !!chartTexture && gl.getError() === gl.NO_ERROR))

    await page.click('#demo')
    await page.click('#pauseDemo')
    const result = await page.evaluate(() => {
      slider.value = slider.max
      slider.dispatchEvent(new Event('input'))
      return [counter.textContent, toggle.dataset.action, copy.style.opacity]
    })
    assert.deepEqual(result, ['16 / 16', 'repeat', '1'])
    await page.click('#pauseDemo')
    await page.waitForFunction(() => playing && time < 1)
    await page.close()
  }
})

test('intro text and fit link stay centered in portrait', async t => {
  const browser = await chromium.launch({ channel: process.env.TIDE_BROWSER || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.goto(url)
  for (const [width, height] of [[1440, 2409], [768, 1024], [720, 720], [451, 800], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height })
    const rows = await page.locator('.intro-lines').evaluate(async intro => {
      await document.fonts.ready
      return Array.from(intro.children, el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const { left, right } = range.getBoundingClientRect()
        return [left, right]
      })
    })
    const lines = width > 450 ? [[rows[0][0], rows[1][1]], rows[2]] : rows
    for (const [left, right] of lines) {
      assert.ok(Math.abs((left + right - width) / 2) < 2, JSON.stringify({ width, left, right }))
    }
  }
})

test('phones can preview and copy a clean link, including when clipboard access is denied', async t => {
  const browser = await chromium.launch({ channel: process.env.TIDE_BROWSER || undefined })
  t.after(() => browser.close())
  for (const [width, height, device] of [[320, 568, 'iPhone'], [390, 844, 'Android'], [844, 390, 'iPhone'], [820, 1180, 'MacIntel']]) {
    const page = await browser.newPage({ viewport: {width, height}, hasTouch: true, userAgent: 'Mozilla/5.0 (' + device + ')' })
    page.setDefaultTimeout(5000)
    await page.addInitScript(platform => {
      Object.defineProperty(navigator, 'platform', {value: platform})
      Object.defineProperty(navigator, 'maxTouchPoints', {value: 5})
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async value => {
        if (window.denied) throw new Error('denied')
        window.copied = value
      }}})
    }, device)
    await page.goto(url + '?from=test#preview')
    assert.equal(await page.isVisible('#mac'), false)
    assert.equal(await page.isVisible('#demo.primary'), true)
    const box = await page.locator('#copySite').boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height)
    await page.click('#copySite')
    const expected = 'https://tingchao.space.mcode.cn/'
    assert.equal(await page.evaluate(() => window.copied), expected)
    await page.evaluate(() => { window.denied = true })
    await page.click('#copySite')
    assert.equal(await page.isVisible('#info[open] #siteAddress'), true)
    assert.equal(await page.inputValue('#siteAddress'), expected)
    await page.click('#dismiss')
    await page.click('#demo')
    await page.waitForSelector('body[data-page=demo] #pauseDemo')
    await page.close()
  }
})

test('Mac download keeps both chip choices when architecture is unknown', async t => {
  const browser = await chromium.launch({ channel: process.env.TIDE_BROWSER || undefined })
  t.after(() => browser.close())
  for (const [architecture, cpu] of [['arm', 'arm64'], ['x86', 'x86_64'], ['', null]]) {
    const page = await browser.newPage({viewport: {width: 720, height: 1280}, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'})
    await page.addInitScript(architecture => {
      Object.defineProperty(navigator, 'userAgentData', {value: {
        platform: 'macOS', mobile: false, getHighEntropyValues: async () => ({architecture, bitness: '64'})
      }})
    }, architecture)
    await page.goto(url)
    assert.equal(await page.isVisible('#copySite'), false)
    assert.equal(await page.isVisible('#mac'), true)
    if (cpu) {
      assert.ok((await page.getAttribute('#mac', 'href')).endsWith('-' + cpu + '.dmg'))
    } else {
      await page.click('#mac')
      assert.equal(await page.locator('#get [data-cpu]:visible').count(), 2)
    }
    await page.close()
  }
})
