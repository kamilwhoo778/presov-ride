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
module.exports = { name, chromium, launch, context }
