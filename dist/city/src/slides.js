// The start screen's slideshow: real shots of the town (assets/slides, made by tools/slides.cjs), one at a time
// with a slow pan and a crossfade, each with one line. It needs nothing from the game, so it runs before the engine
// has loaded, and stops once play begins. Under reduced motion the shots change without pan or fade.
const slides = [...document.querySelectorAll("#slides .slide")], caption = document.getElementById("caption"), EACH = 7000
let at = 0
function show(k) {
  const next = slides[k % slides.length], img = next.querySelector("img")
  // A shot that has not arrived yet is skipped this time round.
  if (!img.complete || !img.naturalWidth) return
  slides[at].classList.remove("on"); at = k % slides.length; next.classList.add("on")
  caption.textContent = next.dataset.caption
  caption.classList.remove("in"); void caption.offsetWidth; caption.classList.add("in")
}
const first = slides[0]?.querySelector("img")
if (first) {
  const shown = () => { window.slidesAt ??= performance.now() }
  if (first.complete && first.naturalWidth) shown(); else first.addEventListener("load", shown, { once: true })
  let k = 0
  const timer = setInterval(() => {
    if (document.body.classList.contains("playing")) return clearInterval(timer)
    if (!document.hidden) show(++k)
  }, EACH)
}
