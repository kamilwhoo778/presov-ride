// Phones and tablets: the browser ends a page that takes too much memory, so they get smaller pictures, load a few
// things at a time and keep no second copies.
const params = new URLSearchParams(location.search)
// An iPad with a trackpad reports a fine pointer and a Mac user agent; its touch points still give it away.
const iPad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
export const LITE = params.has("lite") ? params.get("lite") !== "0" : matchMedia("(pointer: coarse)").matches || iPad

// Runs at most `width` of the given jobs at once.
export function queue(width) {
  const waiting = []
  let busy = 0
  const next = () => { if (busy < width && waiting.length) { busy++; waiting.shift()() } }
  return (job) => new Promise((ok, no) => {
    waiting.push(() => job().then(ok, no).finally(() => { busy--; next() }))
    next()
  })
}
export const take = LITE ? queue(3) : (job) => job()
// Path of the picture or model that suits this device.
export const fit = (url) => (!LITE ? url : url.replace(/(assets\/(?:tex|people)\/)([^/]+\.webp)$/, "$1lite/$2").replace(/bike\.glb$/, "bike-lite.glb"))

export const mode = { half: false } // safe mode: pictures halved once more

// Notices that the last visit was killed by the browser: a visit that ends properly clears its mark, a killed one cannot.
export function watchdog(store) {
  const crashed = LITE && store.get("alive") === "1", mark = (v) => store.set("alive", v)
  if (crashed) { store.set("safe", "1"); store.set("quality", "") }
  mark("1")
  addEventListener("pagehide", () => mark("0"))
  addEventListener("pageshow", () => mark("1"))
  document.addEventListener("visibilitychange", () => mark(document.visibilityState === "hidden" ? "0" : "1"))
  return { crashed, safe: LITE && store.get("safe") === "1", stop: () => mark("0") }
}
