// Quests: offered in a talk, finished on arrival or in a talk, kept in the people's memory across reloads.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Quests, QuestLine, listen, talks, quests as game } from "../dist/city/src/quest.js"
import * as mind from "../dist/city/src/mind.js"

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)))
const { quests: defs } = read("../dist/city/data/quests.json"), book = read("../dist/city/data/voices.json"), city = read("../dist/city/data/city.json")
const src = (f) => readFileSync(new URL(`../dist/city/src/${f}`, import.meta.url), "utf8")

// The data: 3 to 5 quests, Slovak text, givers who exist, places that do not move.
assert.ok(defs.length >= 3 && defs.length <= 5, "3 to 5 quests")
assert.equal(new Set(defs.map((q) => q.id)).size, defs.length, "unique ids")
const stops = new Set(Object.values(city.transit).flatMap((t) => t.stops.map((s) => s[1])))
for (const q of defs) {
  assert.ok(book.people[q.giver], `${q.id}: giver ${q.giver} is a person`)
  for (const k of ["ask", "yes"]) assert.ok(q[k].length === 2 && q[k].every((s) => s.length > 3), `${q.id}: ${k} in vy and ty`)
  assert.ok(q.pitch.length && q.thanks.length && q.title && q.done, `${q.id}: text`)
  assert.ok(q.steps.length >= 1, `${q.id}: steps`)
  for (const p of q.steps) {
    assert.ok(["room", "place", "ride", "talk"].includes(p.go), `${q.id}: kind ${p.go}`)
    assert.ok(p.goal && p.goal.length <= 60, `${q.id}: short goal line`)
    if (p.go === "room") assert.ok(src(p.room === "church" ? "church.js" : "novum.js").includes(`id: "${p.room}"`), `${q.id}: room ${p.room} exists`)
    if (p.go === "ride") {
      assert.ok(stops.has(p.stop), `${q.id}: stop ${p.stop} exists`)
      for (const [x, z] of p.at) assert.ok(Object.values(city.transit).some((t) => t.stops.some((s) => s[1] === p.stop && Math.hypot(s[2] - x, s[3] - z) < 1)), `${q.id}: stop position`)
    }
    if (p.go !== "room") assert.ok(p.at.length && p.r > 0, `${q.id}: where`)
  }
}
const all = JSON.stringify(defs)
assert.ok(/[áäčďéíĺľňóôŕšťúýž]/.test(all), "Slovak")
for (const place of ["Konkatedrál", "Novum", "Divadl", "Trojica", "Neptúnov"]) assert.ok(all.includes(place), place)
assert.ok(!/Ãƒ|Ã|\uFFFD/.test(all), "no broken encoding")

// A fresh memory, as the people's memory from the store would be.
const fresh = () => { const memory = {}; let saves = 0; const q = new Quests(defs, memory, () => saves++); return { memory, q, saves: () => saves } }
const ctx = (person, extra = {}) => ({ person, name: book.people[person].name, manner: "vy", x: 0, z: 0, ...extra })
const pick = (c) => { c.pick?.(); return c }

// Nothing is going on at first, and somebody who gives no quest offers nothing.
{
  const { q } = fresh()
  assert.equal(q.goal, null); assert.equal(q.current, null)
  assert.deepEqual(q.choices(ctx("tomas")), [])
  assert.equal(q.check({ x: 13, z: 15, room: "church", aboard: false }), null, "no quest, no progress")
}

// Started by talking: the giver offers it, yes starts it, the goal line appears, arrival finishes it.
{
  const { memory, q, saves } = fresh()
  const [offer] = q.choices(ctx("maria"))
  assert.equal(offer.id, "quest.kostol.ask"); assert.ok(offer.reply.length && offer.then.length === 2)
  assert.equal(offer.text, "Môžem vám s niečím pomôcť?")
  assert.equal(q.choices(ctx("maria", { manner: "ty" }))[0].text, "Môžem ti s niečím pomôcť?", "ty form")
  pick(offer.then[1]); assert.equal(q.goal, null, "no keeps it off")
  pick(offer.then[0]); assert.equal(q.goal, "Vojdite do Konkatedrály sv. Mikuláša")
  assert.equal(memory.quests.active, "kostol"); assert.ok(saves() > 0, "saved")
  assert.equal(q.check({ x: 13, z: 15, room: null, aboard: false }), null, "outside is not inside")
  const r = q.check({ x: 13, z: 15, room: "church", aboard: false })
  assert.equal(r.done.id, "kostol"); assert.equal(q.goal, null)
  assert.deepEqual(memory.quests.done, ["kostol"])
  assert.deepEqual(q.choices(ctx("maria")), [], "not offered again")
}

// Asked once per talk: after the question come yes and no, not the question again; the next talk offers it again.
{
  const { q } = fresh(), talk1 = ctx("katka", { met: 1 })
  const [offer] = q.choices(talk1); pick(offer)
  assert.deepEqual(q.choices(talk1), [], "not twice in one talk")
  pick(offer.then[1]); assert.deepEqual(q.choices(talk1), [], "not right after no")
  assert.equal(q.choices(ctx("katka", { met: 2 }))[0].id, "quest.balik.ask", "next talk")
}

// Kept across a reload: the memory goes through JSON like the browser store and the quest goes on.
{
  const { memory, q } = fresh()
  pick(q.choices(ctx("zuzana"))[0].then[0])
  q.check({ x: 72, z: 119, room: null, aboard: false })
  assert.equal(q.goal, "Dajte fotku niekomu pri fontáne")
  const again = new Quests(defs, JSON.parse(JSON.stringify(memory)))
  assert.equal(again.goal, "Dajte fotku niekomu pri fontáne"); assert.equal(again.state.from.person, "zuzana")
}

// Finished by a talk: anybody near the fountain, but not the giver, and not far away.
{
  const { q } = fresh(), giver = ctx("zuzana")
  pick(q.choices(giver)[0].then[0])
  assert.deepEqual(q.choices(ctx("jozef", { x: 73, z: 118 })).filter((c) => c.id.endsWith(".1")), [], "not before arriving")
  q.check({ x: 73, z: 118, room: null, aboard: false })
  assert.deepEqual(q.choices(ctx("jozef", { x: 300, z: 300 })), [], "not far away")
  assert.ok(!q.choices({ ...giver, x: 73, z: 118 }).some((c) => c.id === "quest.fontana.1"), "not the giver")
  const hand = q.choices(ctx("jozef", { x: 75, z: 120 }))[0]
  assert.equal(hand.id, "quest.fontana.1"); assert.equal(hand.text, `Toto vám posiela ${giver.name}.`)
  pick(hand); assert.equal(q.goal, null); assert.ok(q.isDone("fontana"))
  assert.equal(q.lastDone.done.id, "fontana", "the line can show it")
}

// Ride: walking to the stop is not enough, riding there is.
{
  const { q } = fresh()
  pick(q.choices(ctx("milan"))[0].then[0])
  assert.equal(q.check({ x: -19, z: -213, room: null, aboard: false }), null, "walked")
  assert.equal(q.check({ x: 150, z: 250, room: null, aboard: true }), null, "on the way")
  assert.equal(q.check({ x: -15, z: -205, room: null, aboard: true }).done.id, "trojica")
}
{
  const { q } = fresh()
  pick(q.choices(ctx("milan"))[0].then[0]); q.check({ x: 150, z: 250, aboard: true }); assert.ok(q.check({ x: 8, z: -96, aboard: false }).done, "got off at the other Trojica")
}

// A new quest replaces the one going on, so nobody is stuck; the old one can be taken again.
{
  const { q } = fresh()
  pick(q.choices(ctx("katka"))[0].then[0]); assert.equal(q.goal, "Odneste balík do Novum")
  pick(q.choices(ctx("anna"))[0].then[0]); assert.equal(q.current.id, "divadlo")
  assert.equal(q.choices(ctx("katka"))[0].id, "quest.balik.ask")
  assert.equal(q.check({ x: 395, z: 530, room: null }).done.id, "divadlo")
}

// Each quest can be finished.
for (const d of defs) {
  const { q } = fresh(), giver = ctx(d.giver)
  pick(q.choices(giver).find((c) => c.id === `quest.${d.id}.ask`).then[0])
  for (const p of d.steps) {
    const [x, z] = p.at?.[0] || [0, 0]
    if (p.go === "talk") pick(q.choices(ctx(d.giver === "jozef" ? "anna" : "jozef", { x, z })).find((c) => c.id.startsWith(`quest.${d.id}.`)))
    else { if (p.go === "ride") q.check({ x: 0, z: 0, aboard: true }); q.check({ x, z, room: p.room || null, aboard: p.go === "ride" }) }
  }
  assert.ok(q.isDone(d.id), `${d.id} can be finished`)
}

// The line on screen: goal, then "Splnené" for a while, then gone.
{
  const el = () => ({ children: [], className: "", textContent: "", attrs: {}, append(...c) { this.children.push(...c); this.firstChild = this.children[0]; this.lastChild = this.children.at(-1) }, setAttribute(k, v) { this.attrs[k] = v }, set innerHTML(_) { this.append(el(), el()) } })
  const hud = el(), doc = { head: el(), body: el(), createElement: () => el(), getElementById: (id) => (id === "hud" ? hud : null) }
  const line = new QuestLine(doc), box = hud.children[0]
  assert.equal(doc.head.children[0].href.endsWith("/dist/city/quest.css"), true, "own stylesheet")
  assert.equal(box.id, "quest"); assert.equal(box.attrs.role, "status")
  line.update(0.016, null); assert.equal(box.className, "")
  line.update(0.016, "Odneste balík do Novum"); assert.equal(box.className, "on"); assert.equal(box.lastChild.textContent, "Odneste balík do Novum")
  line.update(0.016, null, defs[1]); assert.equal(box.className, "done"); assert.equal(box.firstChild.textContent, "Splnené"); assert.equal(box.lastChild.textContent, "Balík je v Novume")
  line.update(2, null); assert.equal(box.className, "done", "stays a moment")
  line.update(4, null); assert.equal(box.className, "", "then goes")
  new QuestLine(undefined).update(0.1, "x") // no page, no error
}

// The talk hook: with the dialogue API it registers for everybody, without it it does nothing.
{
  const off = listen(() => [])
  assert.equal(typeof off, "function"); off()
  if (!talks()) {
    // main without the dialogue API: quiet. No download, no line, the people's memory untouched.
    let fetched = 0, saved = 0; const was = globalThis.fetch; globalThis.fetch = () => { fetched++; return new Promise(() => {}) }
    const crowd = { memory: {}, save: () => saved++ }, hero = { x: 13, z: 15, room: { id: "church" }, aboard: null }
    try { for (let i = 0; i < 3; i++) game.update(0.016, hero, crowd) } finally { globalThis.fetch = was }
    assert.equal(fetched, 0, "no download"); assert.equal(saved, 0, "nothing saved"); assert.deepEqual(crowd.memory, {}, "memory untouched"); assert.equal(game.line, null, "no line")
  }
  if (mind.dialogue?.addChoices) {
    const { q } = fresh(); let got = null
    const real = mind.dialogue.addChoices; mind.dialogue.addChoices = (who, fn) => { got = [who, fn]; return () => {} }
    try { listen((c) => q.choices(c)) } finally { mind.dialogue.addChoices = real }
    assert.equal(got[0], "*"); assert.equal(got[1](ctx("maria"))[0].id, "quest.kostol.ask")
  }
}

// main.js only imports the quests and calls one update.
{
  const main = src("main.js")
  assert.equal((main.match(/quest\.js/g) || []).length, 1); assert.equal((main.match(/quests\.update\(/g) || []).length, 1)
}
console.log(`city-quests: ${defs.length} quests ok`)
