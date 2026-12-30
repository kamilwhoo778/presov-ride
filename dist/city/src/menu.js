// Main menu and pause menu: pages inside the existing #menu panel, buttons on the start screen and the settings form.
import { guessLevel } from "./render.js"
import { load, save, attach } from "./settings.js"
const $ = (id) => document.getElementById(id)

export function initMenu(game, store) {
  const panel = $("menu"), pages = [...panel.querySelectorAll("[data-page]")]
  let values = load()
  const apply = attach(game, () => values)

  const show = (name) => {
    for (const p of pages) p.hidden = p.dataset.page !== name
    panel.dataset.at = name
    if (name === "credits") credits()
    const first = pages.find((p) => p.dataset.page === name)?.querySelector("button,select,input")
    if (panel.classList.contains("on")) first?.focus({ preventScroll: true })
  }
  // The panel opens on its first page whenever main.js opens it (Esc, the menu button, the start screen).
  let wanted = null
  new MutationObserver(() => { if (panel.classList.contains("on")) show(wanted || "main"); wanted = null }).observe(panel, { attributes: true, attributeFilter: ["class"] })
  for (const b of document.querySelectorAll("[data-open]")) b.addEventListener("click", () => {
    if (panel.classList.contains("on")) return show(b.dataset.open)
    wanted = b.dataset.open; $("gear").click()
  })
  // Esc on an inner page goes back one step instead of closing.
  document.addEventListener("keydown", (e) => {
    if (!panel.classList.contains("on")) return
    if (e.code === "Escape" && panel.dataset.at !== "main" && e.target.id !== "words") { e.preventDefault(); e.stopPropagation(); return show("main") }
    if (e.code !== "ArrowDown" && e.code !== "ArrowUp") return
    if (/^(INPUT|SELECT)$/.test(e.target.tagName) && e.target.type !== "checkbox") return
    const list = [...panel.querySelectorAll("[data-page]:not([hidden]) :is(button,select,input), header button")], i = list.indexOf(e.target)
    e.preventDefault(); list[(i + (e.code === "ArrowDown" ? 1 : list.length - 1)) % list.length]?.focus()
  }, true)

  // Graphics: the four tiers stay with main.js; "auto" goes back to the device guess and is saved as no choice.
  // shortcut: automatic step-down under load returns only after a reload, upgrade by exposing main.js's `automatic` flag.
  const quality = $("quality")
  document.addEventListener("change", (e) => {
    if (e.target !== quality || quality.value !== "auto") return
    e.stopPropagation(); store.set("quality", ""); store.set("safe", ""); game.view.setLevel(guessLevel())
  }, true)
  if (!new URLSearchParams(location.search).get("q") && !store.get("quality")) quality.value = "auto"

  // Every other control maps to one value.
  for (const input of panel.querySelectorAll("[data-set]")) {
    const k = input.dataset.set, out = input.parentElement.querySelector("output")
    const show = () => { if (out) out.textContent = values[k] + "%" }
    if (input.type === "checkbox") input.checked = values[k]; else input.value = values[k]
    show()
    input.addEventListener("input", () => { values = { ...values, [k]: input.type === "checkbox" ? input.checked : Number(input.value) }; show(); save(values); apply() })
  }
  $("reset").addEventListener("click", () => {
    values = load({ getItem: () => null }); save(values); apply()
    for (const input of panel.querySelectorAll("[data-set]")) { if (input.type === "checkbox") input.checked = values[input.dataset.set]; else input.value = values[input.dataset.set]; input.dispatchEvent(new Event("input")) }
  })
  apply()

  let read = false
  function credits() {
    if (read) return
    read = true
    fetch("./CREDITS.txt").then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => { $("credits").textContent = t }, () => { read = false })
  }
}
