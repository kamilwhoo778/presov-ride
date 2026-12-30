// Quests: small errands in places of Prešov that do not move, given by people in a conversation.
// The rules (Quests) need no engine or page, so they run in Node tests. The line on screen is QuestLine.
import * as mind from "./mind.js"

const { hypot } = Math
const DONE_FOR = 5

// A line in "vy" and "ty" form, or one form for both.
const form = (s, ctx) => (Array.isArray(s) ? s[ctx?.manner === "ty" ? 1 : 0] : s)

export class Quests {
  // defs: the list from data/quests.json. memory: an object that is saved for us (the people's memory), save: writes it.
  constructor(defs, memory, save = () => {}) {
    this.defs = defs; this.save = save
    const s = (memory.quests ??= {})
    s.done ??= []; s.active ??= null; s.step ??= 0; s.rode ??= false; s.from ??= null
    this.state = s; this.changed = true
  }
  get current() { return this.defs.find((q) => q.id === this.state.active) || null }
  get step() { return this.current?.steps[this.state.step] || null }
  // The text for the line on screen, or null.
  get goal() { return this.step?.goal || null }
  isDone(id) { return this.state.done.includes(id) }
  start(id, from = null) {
    const s = this.state; s.active = id; s.step = 0; s.rode = false; s.from = from; this.changed = true; this.save()
  }
  advance() {
    const q = this.current, s = this.state
    if (!q) return null
    s.step++; s.rode = false; this.changed = true
    if (s.step < q.steps.length) { this.save(); return { step: this.step } }
    if (!s.done.includes(q.id)) s.done.push(q.id)
    s.active = null; s.step = 0; s.from = null; this.save()
    return { done: q }
  }
  // Arrival. at: { x, z, room, aboard }. Returns what changed, or null.
  check(at) {
    const p = this.step
    if (!p) return null
    if (p.go === "ride" && at.aboard && !this.state.rode) { this.state.rode = true; this.save() }
    return reached(p, at, this.state.rode) ? this.advance() : null
  }
  // Choices for the dialogue API: offer a quest, or finish a talk step.
  choices(ctx) {
    const out = [], p = this.step, from = this.state.from
    if (p?.go === "talk" && near(p, ctx) && !(from && from.person === ctx.person && from.name === ctx.name)) {
      const fill = (s) => form(s, ctx).replace("{giver}", from?.name || "")
      out.push({ id: `quest.${this.state.active}.${this.state.step}`, text: fill(p.text), reply: p.reply.map(fill), pick: () => this.finish() })
    }
    for (const q of this.defs) {
      if (q.giver !== ctx.person || this.isDone(q.id) || q.id === this.state.active || this.pitched(q, ctx)) continue
      out.push({
        id: `quest.${q.id}.ask`, text: form(q.ask, ctx), reply: q.pitch.map((s) => form(s, ctx)), pick: () => { this.asked = { id: q.id, person: ctx.person, name: ctx.name, met: ctx.met } },
        then: [
          { id: `quest.${q.id}.yes`, text: form(q.yes, ctx), reply: q.thanks.map((s) => form(s, ctx)), pick: () => this.start(q.id, { person: ctx.person, name: ctx.name }) },
          { id: `quest.${q.id}.no`, text: form(["Teraz nemôžem.", "Teraz nemôžem."], ctx), reply: [form(["[calm] Nič sa nedeje.", "[calm] Nič sa nedeje."], ctx)] },
        ],
      })
    }
    return out
  }
  // Already asked in this talk: the answer follows, the question is not offered twice.
  pitched(q, ctx) { const a = this.asked; return !!a && a.id === q.id && a.person === ctx.person && a.name === ctx.name && a.met === ctx.met }
  finish() { const p = this.step; return p?.go === "talk" ? (this.lastDone = this.advance()) : null }
}

function near(p, at) { return (p.at || []).some(([x, z]) => hypot(x - at.x, z - at.z) <= p.r) }
function reached(p, at, rode) {
  if (p.go === "room") return at.room === p.room
  if (p.go === "place") return near(p, at)
  if (p.go === "ride") return rode && near(p, at)
  return false
}

// The one line on screen: what to do now, and a short "Splnené" when a quest is finished.
export class QuestLine {
  constructor(doc = globalThis.document) {
    if (!doc) return
    const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = new URL("../quest.css", import.meta.url).href; doc.head.append(css)
    this.el = doc.createElement("div"); this.el.id = "quest"; this.el.setAttribute("role", "status")
    this.el.innerHTML = '<small></small><span></span>'; this.tag = this.el.firstChild; this.text = this.el.lastChild
    ;(doc.getElementById("hud") || doc.body).append(this.el)
    this.shown = null; this.hold = 0
  }
  update(dt, goal, done) {
    if (!this.el) return
    if (done) { this.hold = DONE_FOR; this.show("Splnené", done.done || done.title, "done") }
    else if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) this.shown = undefined }
    if (this.hold > 0) return
    if (goal) this.show("Úloha", goal, "on"); else this.show(null)
  }
  show(tag, text, kind) {
    const key = tag ? `${kind}|${text}` : null
    if (key === this.shown) return
    this.shown = key; this.el.className = kind || ""
    if (tag) { this.tag.textContent = tag; this.text.textContent = text }
  }
}

// Talk hook: everything the quests need from the dialogue goes through here.
// mind.dialogue comes with the dialogue rework; without it no quest is offered and nothing else changes.
export const talks = () => typeof mind.dialogue?.addChoices === "function"
export function listen(fn) { return talks() ? mind.dialogue.addChoices("*", fn) : () => {} }

// One instance for the game. main.js calls quests.update(dt, hero, crowd) every frame.
// Without the dialogue API it stays quiet: no download, no line on screen, no change to the memory.
export const quests = {
  book: null, line: null, loading: null,
  update(dt, hero, crowd) {
    if (!this.loading) {
      if (!talks()) { this.loading = true; return }
      this.loading = fetch(new URL("../data/quests.json", import.meta.url)).then((r) => r.json()).then((d) => {
        this.book = new Quests(d.quests, crowd.memory, () => crowd.save()); this.line = new QuestLine()
        listen((ctx) => this.book.choices(ctx))
      }).catch((e) => console.warn("quests", e))
    }
    const b = this.book
    if (!b) return
    const done = b.check({ x: hero.x, z: hero.z, room: hero.room?.id || null, aboard: !!hero.aboard }) || b.lastDone
    b.lastDone = null
    this.line.update(dt, b.goal, done?.done)
  },
}
