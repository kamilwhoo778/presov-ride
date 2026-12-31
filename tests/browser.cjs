// Picks the browser for the Playwright tests. BROWSER=chromium (default) or webkit; DEVICE names a Playwright
// device profile (e.g. "iPhone 15 Pro") whose touch, pixel ratio and user agent are added to every page.
// Each test keeps its own viewport. CHROMIUM_PATH points at a local Chrome or Chromium.
const pw = require("playwright")
const name = process.env.BROWSER || "chromium"
const chromium = name === "chromium"
const { viewport, screen, defaultBrowserType, ...device } = process.env.DEVICE ? pw.devices[process.env.DEVICE] || {} : {}
if (process.env.DEVICE && !pw.devices[process.env.DEVICE]) throw new Error(`unknown DEVICE: ${process.env.DEVICE}`)
// The SwiftShader and GPU flags are Chrome's own; WebKit gets none.
const launch = (options = {}) => pw[name].launch(chromium ? { executablePath: process.env.CHROMIUM_PATH, ...options } : { ...options, args: [] })
const context = (options = {}) => ({ ...options, ...device })
// WebKit on Linux can hang in "scrolling into view" while the page renders, so it taps at the spot instead.
const tap = async (page, selector) => {
  if (chromium) return page.tap(selector)
  const b = await page.locator(selector).boundingBox()
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
}
// Waits until the city is playable: window.ready is set only after the warm-up behind the menu has compiled every
// shader, which takes minutes with software WebGL (SwiftShader) on the CI runners. Fails at once on the page's own
// error message, and prints the loading bar now and then so that a stuck load shows where it stopped.
const ready = async (page, timeout = 15 * 60000) => {
  const t0 = Date.now()
  for (let last = 0; ; ) {
    const s = await page.evaluate(() => ({ ready: !!window.ready, error: document.getElementById("error")?.textContent || "", step: document.getElementById("step")?.textContent || "", bar: document.getElementById("track")?.getAttribute("aria-valuenow") }))
    if (s.ready) return console.log(`ready after ${Math.round((Date.now() - t0) / 1000)} s`)
    if (s.error) throw new Error(`the city failed to load: ${s.error}`)
    if (Date.now() - t0 > timeout) throw new Error(`not ready after ${timeout / 1000} s: ${s.step} ${s.bar}%`)
    if (Date.now() - last > 30000) { last = Date.now(); console.log(`loading ${Math.round((last - t0) / 1000)} s: ${s.step} ${s.bar}%`) }
    await page.waitForTimeout(500)
  }
}
module.exports = { name, chromium, launch, context, tap, ready }
