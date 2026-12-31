// Quests: one day in Prešov. Offered in a talk, taken step by step, with a choice that changes what people say,
// a journal, and kept in the people's memory across reloads (old saves included).
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Quests, QuestLine, Journal, listen, talks, quests as game } from "../dist/city/src/quest.js"
import * as mind from "../dist/city/src/mind.js"

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)))
const data = read("../dist/city/data/quests.json"), { quests: defs, day } = data, book = read("../dist/city/data/voices.json"), city = read("../dist/city/data/city.json")
const src = (f) => readFileSync(new URL(`../dist/city/src/${f}`, import.meta.url), "utf8")
const def = (id) => defs.find((d) => d.id === id)

// The data: five quests with the old ids, Slovak text, givers who exist, places that do not move.
assert.deepEqual(defs.map((q) => q.id), ["kostol", "balik", "trojica", "divadlo", "fontana"], "the five old ids")
const stops = new Set(Object.values(city.transit).flatMap((t) => t.stops.map((s) => s[1])))
const ids = new Set(defs.map((q) => q.id)), keys = Object.fromEntries(defs.map((q) => [q.id, new Set(q.steps.flatMap((p) => (p.options || []).map((o) => o.key)))]))
// Every condition names a quest and, if any, one of its choices.
const conds = (t, out = []) => { if (Array.isArray(t)) t.forEach((x) => conds(x, out)); else if (t && typeof t === "object") { if (t.if) out.push(t.if); for (const v of Object.values(t)) conds(v, out) } return out }
for (const c of conds(defs)) { const [id, key] = c.replace(/^!/, "").split("."); assert.ok(ids.has(id), `condition ${c}: quest`); if (key) assert.ok(keys[id].has(key), `condition ${c}: choice`) }
// Texts in both forms are pairs of real sentences.
const texts = (t, out = []) => { if (typeof t === "string") out.push(t); else if (Array.isArray(t)) t.forEach((x) => texts(x, out)); else if (t && typeof t === "object") for (const k of ["then", "else"]) if (k in t) texts(t[k], out); return out }
for (const q of defs) {
  assert.ok(book.people[q.giver], `${q.id}: giver ${q.giver} is a person`)
  for (const k of ["ask", "yes"]) assert.ok(q[k].length === 2 && q[k].every((s) => s.length > 3), `${q.id}: ${k} in vy and ty`)
  assert.ok(q.pitch.length >= 2 && q.thanks.length && q.title && q.done, `${q.id}: a reason and text`)
  assert.ok(q.steps.length >= 2 && q.steps.length <= 4, `${q.id}: 2 to 4 steps`)
  assert.ok(q.steps.some((p) => p.options?.length >= 2), `${q.id}: a real choice`)
  assert.ok(q.journal && q.after?.text && q.after.reply.length, `${q.id}: journal and payoff`)
  for (const p of q.steps) {
    assert.ok(["room", "place", "ride", "bike", "talk"].includes(p.go), `${q.id}: kind ${p.go}`)
    assert.ok(p.goal && p.goal.length <= 60, `${q.id}: short goal line`)
    if (p.room) assert.ok(src(p.room === "church" ? "church.js" : "novum.js").includes(`id: "${p.room}"`), `${q.id}: room ${p.room} exists`)
    if (p.go === "ride") {
      assert.ok(stops.has(p.stop), `${q.id}: stop ${p.stop} exists`)
      for (const [x, z] of p.at) assert.ok(Object.values(city.transit).some((t) => t.stops.some((s) => s[1] === p.stop && Math.hypot(s[2] - x, s[3] - z) < 1)), `${q.id}: stop position`)
    }
    if (p.go !== "room" && !(p.go === "talk" && p.room)) assert.ok(p.at.length && p.r > 0, `${q.id}: where`)
    if (p.go === "talk") assert.ok(p.text || p.options, `${q.id}: something to say`)
    for (const o of p.options || []) assert.ok(o.key && o.text && o.reply.length, `${q.id}: option ${o.key}`)
    // What the player says fits a choice button on a phone.
    for (const s of texts([p.text, (p.options || []).map((o) => o.text)])) assert.ok(s.length <= 50, `${q.id}: short choice: ${s}`)
  }
  if (q.was) assert.ok(q.was.every((i) => i >= 0 && i < q.steps.length), `${q.id}: old steps map to new ones`)
  for (const s of texts(q)) assert.ok(s.length > 2 && s.length < 140, `${q.id}: line length: ${s}`)
}
// What the game already has: walking, the bicycle, a ride, talks, and both rooms.
const kinds = new Set(defs.flatMap((q) => q.steps.map((p) => p.go)))
for (const k of ["place", "bike", "ride", "talk", "room"]) assert.ok(kinds.has(k), `uses ${k}`)
assert.deepEqual([...new Set(defs.flatMap((q) => q.steps.filter((p) => p.room).map((p) => p.room)))].sort(), ["church", "novum"])
const all = JSON.stringify(data)
assert.ok(/[áäčďéíĺľňóôŕšťúýž]/.test(all), "Slovak")
for (const place of ["Konkatedrál", "Novum", "Divadl", "Trojica", "Neptún", "1347", "Holländer", "Záborského"]) assert.ok(all.includes(place), place)
assert.ok(!/Ãƒ|Ã|\uFFFD/.test(all), "no broken encoding")
assert.ok(day.title && day.empty && day.end, "the day")
// The quests know of each other: each but the first has a line that depends on another.
for (const q of defs.slice(1)) assert.ok(conds([q.pitch, q.steps]).some((c) => !c.startsWith(q.id)), `${q.id}: linked to another quest`)

// A fresh memory, as the people's memory from the store would be.
const fresh = (memory = {}) => { let saves = 0; const q = new Quests(defs, memory, () => saves++); return { memory, q, saves: () => saves } }
const ctx = (person, extra = {}) => ({ person, name: book.people[person].name, manner: "vy", x: 0, z: 0, met: 1, asked: new Set(), ...extra })
const pick = (c) => { c.pick?.(); return c }
const take = (q, person, id) => { const c = q.choices(ctx(person)).find((c) => c.id === `quest.${id}.ask`); assert.ok(c, `${id} offered by ${person}`); pick(c); return pick(c.then[0]) }
const find = (list, id) => { const c = list.find((c) => c.id === id); assert.ok(c, `choice ${id} in ${list.map((c) => c.id)}`); return c }
// Somebody at the step's place (or in its room) who is not the giver.
const stranger = (giver) => (giver === "jozef" ? "anna" : "jozef")
const there = (q, p, extra = {}) => { const [x, z] = p.at?.[0] || [0, 0]; if (p.room) q.check({ x, z, room: p.room, aboard: false }); return ctx(stranger(q.current.giver), { x, z, ...extra }) }
// Play one quest through, picking `key` at its choice.
function play(q, id, key) {
  const d = def(id); take(q, d.giver, id)
  for (const p of d.steps) {
    const [x, z] = p.at?.[0] || [0, 0]
    if (p.go === "talk") {
      const who = there(q, p), base = `quest.${id}.${q.state.step}`
      let list = q.choices(who)
      if (p.text) { const lead = pick(find(list, base)); assert.ok(lead.reply.length, "lead has a reply"); list = lead.then || []; assert.ok(!q.choices(who).some((c) => c.id === base), "lead not twice in one talk") }
      if (p.options) pick(find(list, `${base}.${key}`))
    } else {
      if (p.go === "ride") q.check({ x: 0, z: 0, aboard: true })
      q.check({ x, z, room: p.room || null, aboard: p.go === "ride", riding: p.go === "bike" })
    }
  }
  assert.ok(q.isDone(id), `${id} with ${key} can be finished`)
}

// Nothing is going on at first, and somebody who gives no quest offers nothing.
{
  const { q, memory, saves } = fresh()
  assert.equal(q.goal, null); assert.equal(q.current, null); assert.equal(memory.quests.v, 2); assert.equal(saves(), 0, "a new player writes nothing yet")
  assert.deepEqual(q.choices(ctx("tomas")), [])
  assert.equal(q.check({ x: 13, z: 15, room: "church", aboard: false }), null, "no quest, no progress")
}

// Mária: offered with a reason, yes starts it, the church is step one, a choice inside is step two.
{
  const { memory, q, saves } = fresh()
  const [offer] = q.choices(ctx("maria"))
  assert.equal(offer.id, "quest.kostol.ask"); assert.ok(offer.then.length === 2)
  assert.equal(offer.text, "Môžem vám s niečím pomôcť?")
  assert.ok(offer.reply.some((l) => l.includes("vnuk")) && offer.reply.some((l) => l.includes("Konkatedrále")), "who and why")
  assert.equal(q.choices(ctx("maria", { manner: "ty" }))[0].text, "Môžem ti s niečím pomôcť?", "ty form")
  assert.ok(q.choices(ctx("maria", { manner: "ty" }))[0].reply.some((l) => l.startsWith("Zapáliš")), "ty form in the pitch")
  pick(offer.then[1]); assert.equal(q.goal, null, "no keeps it off")
  pick(offer.then[0]); assert.equal(q.goal, "Vojdite do Konkatedrály sv. Mikuláša")
  assert.equal(memory.quests.active, "kostol"); assert.ok(saves() > 0, "saved"); assert.deepEqual(memory.quests.by.kostol, { person: "maria", name: book.people.maria.name })
  assert.equal(q.check({ x: 13, z: 15, room: null, aboard: false }), null, "outside is not inside")
  assert.deepEqual(q.check({ x: 13, z: 15, room: "church", aboard: false }).step, def("kostol").steps[1])
  assert.equal(q.goal, "Opýtajte sa v kostole, kde sú sviečky")
  q.check({ x: 13, z: 15, room: null }); assert.deepEqual(q.choices(ctx("jozef")).filter((c) => c.id.startsWith("quest.kostol.1")), [], "only inside the church")
  q.check({ x: 13, z: 15, room: "church" })
  assert.deepEqual(q.choices(ctx("maria", { name: "iná" })).filter((c) => c.id.startsWith("quest.kostol.1")).length, 2, "another Mária inside may answer")
  assert.deepEqual(q.choices(ctx("maria")).filter((c) => c.id.startsWith("quest.kostol.1")), [], "not the giver")
  const opts = q.choices(ctx("jozef")).filter((c) => c.id.startsWith("quest.kostol.1."))
  assert.deepEqual(opts.map((c) => c.id), ["quest.kostol.1.jano", "quest.kostol.1.obaja"])
  assert.ok(opts[0].reply.some((l) => l.includes("1347")), "history inside")
  const r = pick(opts[1]); assert.ok(q.isDone("kostol")); assert.equal(q.lastDone.done.id, "kostol"); assert.equal(memory.quests.picks.kostol, "obaja")
  assert.equal(q.goal, null); assert.deepEqual(memory.quests.done, ["kostol"]); assert.equal(r.pick(), null, "picking again does nothing")
  assert.ok(!q.choices(ctx("maria")).some((c) => c.id === "quest.kostol.ask"), "not offered again")
}

// The choice changes the payoff, the journal and what others say later.
for (const [key, said, line] of [["jano", "každú nedeľu", "horí sviečka"], ["obaja", "Aj za mladých", "dve sviečky"]]) {
  const { q } = fresh(); play(q, "kostol", key)
  const after = find(q.choices(ctx("maria")), "quest.kostol.after")
  assert.ok(after.reply.join(" ").includes(said), `${key}: Mária's answer`)
  assert.equal(q.choices(ctx("maria", { asked: new Set(["quest.kostol.after"]) })).filter((c) => c.id === "quest.kostol.after").length, 0, "said once")
  assert.ok(!q.choices(ctx("maria", { name: "Iná" })).some((c) => c.id === "quest.kostol.after"), "only the giver herself")
  assert.ok(q.journal()[0].text.includes(line), `${key}: journal`)
  assert.ok(find(q.choices(ctx("katka")), "quest.balik.ask").reply.some((l) => l.includes("pani Márie")), "Katka knows")
  assert.ok(find(q.choices(ctx("zuzana")), "quest.fontana.ask").reply[0].includes("pani Márie"), "Zuzka knows")
  take(q, "zuzana", "fontana"); q.check({ x: 73, z: 118 })
  const hand = find(q.choices(ctx("jozef", { x: 74, z: 119 })), "quest.fontana.1")
  assert.equal(hand.reply.some((l) => l.includes("sviečku aj za mladých")), key === "obaja", `${key}: the grandparents know of the second candle`)
}

// Katka: Novum, the bride's sibling, the invitation; Zuzka and the finale follow it.
for (const key of ["pridem", "nie"]) {
  const { q, memory } = fresh(); take(q, "katka", "balik")
  assert.equal(q.goal, "Odneste topánky do Novum")
  q.check({ x: 200, z: 600, room: "novum" }); assert.equal(q.goal, "Opýtajte sa v Novume na nevestu")
  const who = ctx("jozef", { x: 200, z: 600 }), lead = pick(find(q.choices(who), "quest.balik.1"))
  assert.ok(lead.reply.includes("Som jej {brat|sestra}, hneď jej ich dám."), "sibling by the speaker's sex")
  assert.ok(!q.isDone("balik"), "the lead alone does not finish")
  assert.deepEqual(q.choices(who).map((c) => c.id).filter((i) => i.startsWith("quest.balik.1")), ["quest.balik.1.pridem", "quest.balik.1.nie"], "options follow in the talk")
  assert.ok(q.choices({ ...who, met: 2 }).some((c) => c.id === "quest.balik.1"), "next talk starts again")
  pick(find(lead.then, `quest.balik.1.${key}`)); assert.ok(q.isDone("balik")); assert.equal(memory.quests.picks.balik, key)
  assert.equal(find(q.choices(ctx("zuzana")), "quest.fontana.ask").reply.some((l) => l.includes("pozvali")), key === "pridem", `${key}: Zuzka knows`)
  assert.ok(find(q.choices(ctx("milan")), "quest.trojica.ask").reply.some((l) => l.includes("svadbu")), "Milan knows of the wedding")
  assert.equal(find(q.choices(ctx("katka")), "quest.balik.after").reply.some((l) => l.includes("Zuzku")), key === "pridem")
}

// Milan: walk to the stop, ride (walking is not riding), then truth or cover at Trojica.
for (const key of ["pravda", "kryt"]) {
  const { q, memory } = fresh(); take(q, "milan", "trojica")
  assert.equal(q.goal, "Počkajte na zastávke Na Hlavnej")
  assert.equal(q.check({ x: -19, z: -213, aboard: false }), null, "Trojica first does not count")
  assert.ok(q.check({ x: 154, z: 257, aboard: false }).step, "at the stop")
  assert.equal(q.check({ x: -19, z: -213, room: null, aboard: false }), null, "walked")
  assert.equal(q.check({ x: 150, z: 250, room: null, aboard: true }), null, "on the way")
  assert.ok(q.check({ x: -15, z: -205, room: null, aboard: true }).step, "rode there")
  assert.deepEqual(q.choices(ctx("jozef", { x: 150, z: 250 })).filter((c) => c.id.startsWith("quest.trojica")), [], "not far away")
  const lead = pick(find(q.choices(ctx("jozef", { x: 10, z: -100 })), "quest.trojica.2"))
  pick(find(lead.then, `quest.trojica.2.${key}`)); assert.ok(q.isDone("trojica")); assert.equal(memory.quests.picks.trojica, key)
  const after = find(q.choices(ctx("milan")), "quest.trojica.after").reply.join(" ")
  assert.ok(key === "kryt" ? after.includes("šoférujem") : after.includes("o kolene"), `${key}: Milan's answer`)
  assert.ok(q.journal()[0].text.includes(key === "kryt" ? "tajomstvom" : "masť"), `${key}: journal`)
  assert.ok(find(q.choices(ctx("anna")), "quest.divadlo.ask").reply.some((l) => l.includes("Môj otec")), "Anna knows")
}
{
  const { q } = fresh(); take(q, "milan", "trojica"); q.check({ x: 189, z: 291 }); q.check({ x: 150, z: 250, aboard: true }); assert.ok(q.check({ x: 8, z: -96, aboard: false }).step, "got off at the other Trojica")
}

// Anna: on the bicycle, walking there is not enough; then the fairy tale or the drama.
for (const key of ["rozpravka", "cinohra"]) {
  const { q } = fresh(); take(q, "anna", "divadlo")
  assert.equal(q.check({ x: 395, z: 528, riding: false }), null, "walked")
  assert.ok(q.check({ x: 395, z: 528, riding: true }).step, "cycled")
  const lead = pick(find(q.choices(ctx("jozef", { x: 396, z: 530 })), "quest.divadlo.1"))
  assert.ok(lead.reply.some((l) => l.includes("Župčanoch")), "who Záborský was")
  pick(find(lead.then, `quest.divadlo.1.${key}`))
  const after = find(q.choices(ctx("anna")), "quest.divadlo.after")
  assert.equal(after.text, key === "cinohra" ? "Večer hrajú činohru. Skúste ju s deťmi." : "Cez deň hrajú rozprávku pre deti.")
  assert.ok(after.reply[0].includes(key === "cinohra" ? "Činohra" : "Rozprávka"))
}

// Zuzka: the fountain, the photo, stay or go; Jozef talks of the wedding afterwards.
for (const key of ["zostat", "ist"]) {
  const { q } = fresh(), giver = ctx("zuzana")
  take(q, "zuzana", "fontana")
  assert.deepEqual(q.choices(ctx("jozef", { x: 73, z: 118 })).filter((c) => c.id.startsWith("quest.fontana.1")), [], "not before arriving")
  q.check({ x: 73, z: 118, room: null, aboard: false })
  assert.deepEqual(q.choices(ctx("jozef", { x: 300, z: 300 })), [], "not far away")
  assert.ok(!q.choices({ ...giver, x: 73, z: 118 }).some((c) => c.id.startsWith("quest.fontana.1")), "not the giver")
  const hand = find(q.choices(ctx("jozef", { x: 75, z: 120 })), "quest.fontana.1")
  assert.equal(hand.text, `Toto vám posiela ${giver.name}.`); assert.ok(hand.reply.some((l) => l.includes("Holländer")))
  assert.ok(!hand.reply.some((l) => l.includes("sviečku") || l.includes("topánky")), "nothing about quests not done")
  pick(hand); pick(find(hand.then, `quest.fontana.1.${key}`)); assert.equal(q.goal, null); assert.ok(q.isDone("fontana"))
  assert.equal(q.lastDone.done.id, "fontana", "the line can show it")
  assert.equal(find(q.choices(ctx("zuzana")), "quest.fontana.after").reply[0].includes("fotke"), key === "zostat")
  const news = find(q.choices(ctx("jozef")), "quest.fontana.news0"); assert.ok(news.reply.join(" ").includes("Holländer"))
  assert.ok(!q.choices(ctx("jozef", { asked: new Set(["quest.fontana.news0"]) })).some((c) => c.id === "quest.fontana.news0"), "news once")
  assert.ok(!q.choices(ctx("tomas")).some((c) => c.id.includes("news")), "only Jozef")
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
  take(q, "zuzana", "fontana")
  q.check({ x: 72, z: 119, room: null, aboard: false })
  assert.equal(q.goal, "Dajte fotku niekomu zo svadby pri fontáne")
  const again = new Quests(defs, JSON.parse(JSON.stringify(memory)))
  assert.equal(again.goal, "Dajte fotku niekomu zo svadby pri fontáne"); assert.equal(again.state.from.person, "zuzana")
  const d = fresh(); play(d.q, "kostol", "obaja"); const back = new Quests(defs, JSON.parse(JSON.stringify(d.memory)))
  assert.equal(back.state.picks.kostol, "obaja"); assert.ok(find(back.choices(ctx("maria")), "quest.kostol.after").reply[0].includes("Aj za mladých"), "choice kept")
}

// Old saves (before choices): done stays done, a quest going on keeps its place, nothing breaks.
{
  const old = (s) => fresh({ quests: s, "maria-Mária": { met: 3, asked: ["quest.kostol.ask"] } })
  // Done ones: journal with the default line, no payoff talk because nobody is known as the giver.
  let { q, memory, saves } = old({ done: ["kostol", "fontana"], active: null, step: 0, rode: false, from: null })
  assert.equal(memory.quests.v, 2); assert.ok(saves() > 0, "the migrated save is written"); assert.deepEqual(memory.quests.picks, {}); assert.equal(memory["maria-Mária"].met, 3, "people untouched")
  assert.deepEqual(q.journal().map((e) => e.id), ["kostol", "fontana"]); assert.ok(q.journal()[0].text.includes("horí sviečka"), "default line")
  assert.ok(!q.choices(ctx("maria")).some((c) => c.id.startsWith("quest.kostol")), "done is done")
  assert.ok(find(q.choices(ctx("jozef")), "quest.fontana.news0"), "news still come")
  // Mid-ride on Trojica: old step 0 was the ride, now step 1; having boarded is kept.
  ;({ q } = old({ done: [], active: "trojica", step: 0, rode: true, from: { person: "milan", name: "Milan" } }))
  assert.equal(q.goal, "Odvezte sa trolejbusom na zastávku Trojica"); assert.ok(q.check({ x: -19, z: -213, aboard: false }).step, "boarded before the reload")
  assert.deepEqual(q.state.by.trojica, { person: "milan", name: "Milan" })
  // Fountain talk: old step 1 is still the talk.
  ;({ q } = old({ done: ["balik"], active: "fontana", step: 1, rode: false, from: { person: "zuzana", name: "Zuzka" } }))
  assert.equal(q.goal, "Dajte fotku niekomu zo svadby pri fontáne")
  assert.ok(find(q.choices(ctx("jozef", { x: 73, z: 118 })), "quest.fontana.1").reply.some((l) => l.includes("bosá")), "old done ones count for the links")
  // Church and Novum: step 0 stays step 0.
  for (const id of ["kostol", "balik", "divadlo"]) { ({ q } = old({ done: [], active: id, step: 0, rode: false, from: null })); assert.equal(q.goal, def(id).steps[0].goal, id) }
  // A broken or unknown one does not get stuck.
  ;({ q } = old({ done: [], active: "nic", step: 4, rode: true, from: null })); assert.equal(q.current, null); assert.equal(q.goal, null)
  ;({ q } = old({ done: [], active: "kostol", step: 7 })); assert.equal(q.goal, def("kostol").steps[0].goal)
  // Migrated once: loading the migrated save again does not move the step again.
  const m = old({ done: [], active: "trojica", step: 0, rode: false, from: null }); const twice = new Quests(defs, JSON.parse(JSON.stringify(m.memory)))
  assert.equal(twice.state.step, 1, "not migrated twice")
  // Without anything in it.
  ;({ q } = old({})); assert.deepEqual(q.state.done, []); assert.equal(q.goal, null)
}

// A new quest replaces the one going on, so nobody is stuck; the old one can be taken again.
{
  const { q } = fresh()
  take(q, "katka", "balik"); assert.equal(q.goal, "Odneste topánky do Novum")
  take(q, "anna", "divadlo"); assert.equal(q.current.id, "divadlo")
  assert.equal(q.choices(ctx("katka"))[0].id, "quest.balik.ask")
  assert.ok(q.check({ x: 395, z: 530, room: null, riding: true }).step)
}

// Each quest with each choice can be finished, and all five in a row end the day.
for (const d of defs) for (const key of d.steps.find((p) => p.options).options.map((o) => o.key)) play(fresh().q, d.id, key)
{
  const { q } = fresh(); for (const d of defs) { assert.ok(!q.allDone); play(q, d.id, d.steps.find((p) => p.options).options[0].key) }
  assert.ok(q.allDone); assert.deepEqual(q.journal().map((e) => e.id), defs.map((d) => d.id))
}

// The line on screen: goal, then "Splnené" for a while, then gone.
const el = () => ({ children: [], className: "", attrs: {}, _t: "", get textContent() { return this._t + this.children.map((c) => c.textContent).join("") }, set textContent(v) { this._t = v; this.children = [] }, append(...c) { this.children.push(...c); this.firstChild = this.children[0]; this.lastChild = this.children.at(-1) }, setAttribute(k, v) { this.attrs[k] = v }, set innerHTML(_) { this.append(el(), el()) } })
{
  const hud = el(), doc = { head: el(), body: el(), createElement: () => el(), getElementById: (id) => (id === "hud" ? hud : null) }
  const line = new QuestLine(doc), box = hud.children[0]
  assert.equal(doc.head.children[0].href.endsWith("/dist/city/quest.css"), true, "own stylesheet")
  assert.equal(box.id, "quest"); assert.equal(box.attrs.role, "status")
  line.update(0.016, null); assert.equal(box.className, "")
  line.update(0.016, "Odneste topánky do Novum"); assert.equal(box.className, "on"); assert.equal(box.lastChild.textContent, "Odneste topánky do Novum")
  line.update(0.016, null, defs[1]); assert.equal(box.className, "done"); assert.equal(box.firstChild.textContent, "Splnené"); assert.equal(box.lastChild.textContent, "Topánky sú u nevesty")
  line.update(2, null); assert.equal(box.className, "done", "stays a moment")
  line.update(4, null); assert.equal(box.className, "", "then goes")
  new QuestLine(undefined).update(0.1, "x") // no page, no error
}

// The journal page: empty at first, the quest going on on top, done ones with their line, the end of the day.
{
  const list = el(), doc = { createElement: (tag) => Object.assign(el(), { tag }), getElementById: (id) => (id === "journal" ? list : null) }
  const j = new Journal(doc, day), { q } = fresh()
  j.update(q); assert.equal(list.children.length, 1); assert.equal(list.children[0].className, "empty"); assert.equal(list.textContent, day.empty)
  take(q, "maria", "kostol"); j.update(q)
  assert.equal(list.children[0].className, "now"); assert.deepEqual(list.children[0].children.map((c) => c.tag), ["small", "b", "span"])
  assert.equal(list.children[0].children[2].textContent, "Vojdite do Konkatedrály sv. Mikuláša")
  const before = list.children[0]; j.update(q); assert.equal(list.children[0], before, "not redrawn when nothing changed")
  q.check({ room: "church", x: 13, z: 15 }); pick(find(q.choices(ctx("jozef")), "quest.kostol.1.jano")); j.update(q)
  assert.equal(list.children.length, 1); assert.equal(list.children[0].children[0].textContent, "Splnené"); assert.ok(list.children[0].children[2].textContent.includes("sviečka"))
  const all = fresh().q; for (const d of defs) play(all, d.id, d.steps.find((p) => p.options).options[1].key); j.update(all)
  assert.equal(list.children[0].className, "end"); assert.equal(list.children.length, 6); assert.ok(!list.textContent.includes("Na jednej svadobnej fotke"), "went, so not on the photo")
  assert.ok(!/<|>/.test(list.textContent), "plain text")
  new Journal(undefined, day).update(q); new Journal({ getElementById: () => null }, day).update(q) // no page, no error
  const html = readFileSync(new URL("../dist/city/index.html", import.meta.url), "utf8")
  assert.match(html, /data-open="journal"/); assert.match(html, /data-page="journal"/); assert.match(html, /id="journal"/)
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

// Through the real dialogue: Mind shows the lead, then the options, and the reply knows the speaker's sex.
{
  const { q } = fresh(); take(q, "katka", "balik"); q.check({ x: 200, z: 600, room: "novum" })
  mind.dialogue.clear(); const off = mind.dialogue.addChoices("*", (c) => q.choices(c))
  try {
    const who = book.people.jozef, m = new mind.Mind(who, who.name, book, {}, () => 0.5, () => new Date(2026, 0, 1, 15))
    m.greet({ x: 200, z: 600 })
    const lead = m.choices().find((c) => c[0].quest?.id === "quest.balik.1"); assert.ok(lead, "lead in the list")
    const said = m.reply(lead[0], { x: 200, z: 600 }); assert.ok(said.lines.some((l) => l[1] === "Som jej brat, hneď jej ich dám."), "man's form")
    const next = m.choices().filter((c) => c[0].quest).map((c) => c[0].quest.id); assert.deepEqual(next, ["quest.balik.1.pridem", "quest.balik.1.nie"], "options, no lead again")
    m.reply(m.choices().find((c) => c[0].quest?.id === "quest.balik.1.nie")[0], { x: 200, z: 600 }); assert.ok(q.isDone("balik")); assert.equal(q.state.picks.balik, "nie")
  } finally { off(); mind.dialogue.clear() }
}

// main.js only imports the quests and calls one update; the update passes the bicycle along.
{
  const main = src("main.js")
  assert.equal((main.match(/quest\.js/g) || []).length, 1); assert.equal((main.match(/quests\.update\(/g) || []).length, 1)
  assert.match(src("quest.js"), /riding: !!hero\.riding/)
}
console.log(`city-quests: ${defs.length} quests ok`)
