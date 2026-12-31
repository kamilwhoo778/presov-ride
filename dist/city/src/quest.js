// Quests: small errands in places of Prešov that do not move, given by people in a conversation.
// The rules (Quests) need no engine or page, so they run in Node tests. The line on screen is QuestLine.
import * as mind from "./mind.js"

const { hypot } = Math
const DONE_FOR = 5

// A line in "vy" and "ty" form, or one form for both.
const form = (s, ctx) => (Array.isArray(s) ? s[ctx?.manner === "ty" ? 1 : 0] : s)
const same = (a, ctx) => !!a && a.person === ctx.person && a.name === ctx.name
const VERSION = 2

export class Quests {
  // defs: the list from data/quests.json. memory: an object that is saved for us (the people's memory), save: writes it.
  constructor(defs, memory, save = () => {}) {
    this.defs = defs; this.save = save
    const old = !!memory.quests, s = (memory.quests ??= {})
    s.done ??= []; s.active ??= null; s.step ??= 0; s.rode ??= false; s.from ??= null; s.picks ??= {}; s.by ??= {}
    this.state = s; this.changed = true
    if (!old) s.v = VERSION
    else if (s.v !== VERSION) this.migrate()
  }
  // A save from before the choices: done stays done, a quest going on keeps its place through the quest's own "was".
  migrate() {
    const s = this.state, q = this.current
    if (q) { const at = q.was ? q.was[s.step] : s.step; s.step = at >= 0 && at < q.steps.length ? at : 0; if (s.from && !s.by[q.id]) s.by[q.id] = s.from }
    else { s.active = null; s.step = 0; s.rode = false; s.from = null }
    s.v = VERSION; this.save()
  }
  get current() { return this.defs.find((q) => q.id === this.state.active) || null }
  get step() { return this.current?.steps[this.state.step] || null }
  // The text for the line on screen, or null.
  get goal() { return this.step?.goal || null }
  isDone(id) { return this.state.done.includes(id) }
  get allDone() { return this.defs.every((q) => this.isDone(q.id)) }
  // "id" is done, "id.key" is done with that choice, "!..." is the opposite.
  test(cond) {
    const not = cond[0] === "!", [id, key] = (not ? cond.slice(1) : cond).split(".")
    const yes = this.isDone(id) && (!key || this.state.picks[id] === key)
    return not ? !yes : yes
  }
  // One text: a string, [vy, ty] or { if, then, else }. Null when the condition leaves it out.
  text(t, ctx) {
    while (t && typeof t === "object" && !Array.isArray(t)) t = this.test(t.if) ? t.then : t.else
    return t == null ? null : form(t, ctx).replace("{giver}", this.state.from?.name || "")
  }
  lines(list, ctx) { return (list || []).map((t) => this.text(t, ctx)).filter((t) => t != null) }
  start(id, from = null) {
    const s = this.state; s.active = id; s.step = 0; s.rode = false; s.from = from; s.by[id] = from; delete s.picks[id]; this.led = null; this.changed = true; this.save()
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
  // Arrival. at: { x, z, room, aboard, riding }. Returns what changed, or null.
  check(at) {
    this.at = at
    const p = this.step
    if (!p) return null
    if (p.go === "ride" && at.aboard && !this.state.rode) { this.state.rode = true; this.save() }
    return reached(p, at, this.state.rode) ? this.advance() : null
  }
  // Choices for the dialogue API: offer a quest, take a talk step, and afterwards what people say about it.
  choices(ctx) {
    const out = [], s = this.state, p = this.step
    if (p?.go === "talk" && this.here(p, ctx) && !same(s.from, ctx)) {
      const base = `quest.${s.active}.${s.step}`, step = s.step
      const option = (o) => ({ id: `${base}.${o.key}`, text: this.text(o.text, ctx), reply: this.lines(o.reply, ctx), pick: () => this.finish(o.key, step) })
      const led = this.led && this.led.id === base && same(this.led, ctx) && this.led.met === ctx.met
      if (p.text && !led) out.push({ id: base, text: this.text(p.text, ctx), reply: this.lines(p.reply, ctx), then: p.options?.map(option), pick: p.options ? () => { this.led = { id: base, person: ctx.person, name: ctx.name, met: ctx.met } } : () => this.finish(null, step) })
      else if (p.options && (led || !p.text)) for (const o of p.options) out.push(option(o))
    }
    const told = (id) => ctx.asked?.has(id)
    for (const q of this.defs) {
      if (!this.isDone(q.id)) continue
      const id = `quest.${q.id}.after`
      if (q.after && same(s.by[q.id], ctx) && !told(id)) out.push({ id, text: this.text(q.after.text, ctx), reply: this.lines(q.after.reply, ctx) })
      ;(q.news || []).forEach((n, i) => { const id = `quest.${q.id}.news${i}`; if (n.who === ctx.person && (!n.if || this.test(n.if)) && !told(id)) out.push({ id, text: this.text(n.text, ctx), reply: this.lines(n.reply, ctx) }) })
    }
    for (const q of this.defs) {
      if (q.giver !== ctx.person || this.isDone(q.id) || q.id === s.active || this.pitched(q, ctx)) continue
      out.push({
        id: `quest.${q.id}.ask`, text: form(q.ask, ctx), reply: this.lines(q.pitch, ctx), pick: () => { this.asked = { id: q.id, person: ctx.person, name: ctx.name, met: ctx.met } },
        then: [
          { id: `quest.${q.id}.yes`, text: form(q.yes, ctx), reply: this.lines(q.thanks, ctx), pick: () => this.start(q.id, { person: ctx.person, name: ctx.name }) },
          { id: `quest.${q.id}.no`, text: form(["Teraz nemôžem.", "Teraz nemôžem."], ctx), reply: [form(["[calm] Nič sa nedeje.", "[calm] Nič sa nedeje."], ctx)] },
        ],
      })
    }
    return out
  }
  // Where a talk step can be taken: in its room, or near its place.
  here(p, ctx) { return p.room ? this.at?.room === p.room : near(p, ctx) }
  // Already asked in this talk: the answer follows, the question is not offered twice.
  pitched(q, ctx) { const a = this.asked; return !!a && a.id === q.id && a.person === ctx.person && a.name === ctx.name && a.met === ctx.met }
  // A talk step is taken, with the key of the option picked. A choice left over from an earlier step does nothing.
  finish(key = null, step = this.state.step) {
    const p = this.step
    if (p?.go !== "talk" || step !== this.state.step) return null
    if (key) this.state.picks[this.state.active] = key
    this.led = null
    return (this.lastDone = this.advance())
  }
  // The journal: the quest going on first, then the finished ones in the order they were done.
  journal() {
    const list = this.state.done.map((id) => this.defs.find((q) => q.id === id)).filter(Boolean).map((q) => ({ id: q.id, title: q.title, text: this.text(q.journal, { manner: "vy" }) || q.done }))
    const q = this.current
    if (q) list.unshift({ id: q.id, title: q.title, text: this.goal, now: true })
    return list
  }
}

function near(p, at) { return (p.at || []).some(([x, z]) => hypot(x - at.x, z - at.z) <= p.r) }
function reached(p, at, rode) {
  if (p.go === "room") return at.room === p.room
  if (p.go === "place") return near(p, at)
  if (p.go === "ride") return rode && near(p, at)
  if (p.go === "bike") return !!at.riding && near(p, at)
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

// The journal page of the menu (#journal in index.html): plain text in a list, redrawn only when it changes.
export class Journal {
  constructor(doc = globalThis.document, day = {}) {
    this.doc = doc; this.day = day; this.el = doc?.getElementById?.("journal") || null; this.key = null
  }
  update(book) {
    if (!this.el) return
    const items = book.journal(), end = book.allDone ? this.day.end : null, key = JSON.stringify([items, end])
    if (key === this.key) return
    this.key = key; this.el.textContent = ""
    const li = (kind, ...parts) => {
      const e = this.doc.createElement("li"); if (kind) e.className = kind
      for (const [tag, text] of parts) { const t = this.doc.createElement(tag); t.textContent = text; e.append(t) }
      this.el.append(e)
    }
    if (end) li("end", ["span", end])
    for (const it of items) li(it.now ? "now" : "", ["small", it.now ? "Práve" : "Splnené"], ["b", it.title], ["span", it.text])
    if (!items.length) li("empty", ["span", this.day.empty || ""])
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
  // Called under the loading screen (warmup.js), else on the first update.
  load(crowd) {
    if (!this.loading) {
      if (!talks()) return (this.loading = true)
      this.loading = fetch(new URL("../data/quests.json", import.meta.url)).then((r) => r.json()).then((d) => {
        this.book = new Quests(d.quests, crowd.memory, () => crowd.save()); this.line = new QuestLine(); this.journal = new Journal(undefined, d.day)
        listen((ctx) => this.book.choices(ctx))
      }).catch((e) => console.warn("quests", e))
    }
    return this.loading
  },
  update(dt, hero, crowd) {
    this.load(crowd)
    const b = this.book
    if (!b) return
    const done = b.check({ x: hero.x, z: hero.z, room: hero.room?.id || null, aboard: !!hero.aboard, riding: !!hero.riding }) || b.lastDone
    b.lastDone = null
    this.line.update(dt, b.goal, done?.done)
    if (done || b.changed) { b.changed = false; this.journal.update(b) }
  },
}
