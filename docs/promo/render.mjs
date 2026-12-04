// Renders docs/promo/hero.html to PNG with Puppeteer.
//
//   npm i puppeteer-core            # no bundled browser; we drive an installed one
//   node docs/promo/render.mjs      # -> rp-hero.png (1920x1080), rp-hero@2x.png (3840x2160)
//
// Set BROWSER_PATH if Edge/Chrome lives somewhere else on your machine.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = path.dirname(fileURLToPath(import.meta.url))
const page_url = `file:///${path.join(here, 'hero.html').replace(/\\/g, '/')}`

const candidates = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean)

const browser_path = candidates.find((p) => existsSync(p))
if (!browser_path) {
  throw new Error(`No Chromium browser found. Set BROWSER_PATH. Tried:\n${candidates.join('\n')}`)
}

const browser = await puppeteer.launch({
  executablePath: browser_path,
  headless: 'new',
  args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--hide-scrollbars']
})

try {
  const page = await browser.newPage()
  const poster = () => page.$('.poster')

  for (const [scale, name] of [
    [2, 'rp-hero@2x.png'],
    [1, 'rp-hero.png']
  ]) {
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: scale })
    await page.goto(page_url, { waitUntil: 'networkidle0' })
    await page.evaluate(() => document.fonts.ready)
    // Let blur/filter layers settle before capturing.
    await new Promise((r) => setTimeout(r, 350))
    await (await poster()).screenshot({ path: path.join(here, name) })
    console.log(`wrote ${name} @${scale}x`)
  }
} finally {
  await browser.close()
}
