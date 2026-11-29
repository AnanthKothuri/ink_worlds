// Dev helper: renders the app in headless Chrome and saves a screenshot.
// Usage: node scripts/screenshot.mjs <url> <out.png> [waitMs] [keys]
// keys: optional comma list of "Key:ms" holds, e.g. "KeyW:1500,KeyA:500"
import puppeteer from 'puppeteer-core'

const [url = 'http://localhost:5173', out = 'shot.png', wait = '4000', keys = ''] = process.argv.slice(2)
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage()
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: Number(process.env.DPR ?? 1) })
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warn') && !m.text().includes('GL Driver')) console.log('[page]', m.type(), m.text()) })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto(url, { waitUntil: 'load', timeout: 60000 })
await new Promise((r) => setTimeout(r, Number(wait)))
for (const k of keys.split(',').filter(Boolean)) {
  const [code, ms] = k.split(':')
  await page.keyboard.down(code)
  await new Promise((r) => setTimeout(r, Number(ms)))
  await page.keyboard.up(code)
}
if (keys) await new Promise((r) => setTimeout(r, 800))
await page.screenshot({ path: out })
await browser.close()
console.log('saved', out)
