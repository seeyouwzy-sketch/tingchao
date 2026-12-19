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
