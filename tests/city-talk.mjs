// People answer the choices the player picks, follow up on what was said, remember earlier talks, point the right way
// and always have an answer. Quests can add their own choices.
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { direction, Mind, PLACES, dialogue } from "../dist/city/src/mind.js"
const book = JSON.parse(readFileSync(new URL("../dist/city/data/voices.json", import.meta.url)))
const at = (h) => () => new Date(2026, 0, 1, h), where = { x: 40, z: 60, yaw: 1 }, key = (c) => c[0].quest?.id || (c[0].place ? "p_" + c[0].place : c[0].intent + (c[0].topic ?? ""))
const texts = (lines) => lines.map((l) => l[1]).join(" ")
const [first, person] = Object.entries(book.people)[0]

// Choices, and nothing else: 3 or 4, all different, the last one says goodbye.
{
  const m = new Mind(person, person.name, book, {}, Math.random, at(15)); m.greet(where)
  const list = m.choices(); assert.ok(list.length >= 3 && list.length <= 4); assert.equal(list.at(-1)[0].intent, "bye")
  assert.equal(new Set(list.map((c) => c[1][1])).size, list.length, "choices differ")
}
// The time of day decides the greeting and what is offered.
for (const [h, k] of [[7, "g_morning"], [20, "g_evening"], [23, "g_night"]]) {
  const m = new Mind(person, person.name, book, {}, Math.random, at(h)), said = m.greet(where)[0][1]
  assert.ok(book.say[person.voice][k].some((l) => l[1] === said), `${h} h: ${said}`)
}
{
  const m = new Mind(person, person.name, book, { met: 1, name: 1 }, Math.random, at(20)); m.greet(where)
  assert.ok(m.choices().some((c) => c[0].intent === "drink"), "evening: where to go tonight")
  const n = new Mind(person, person.name, book, { met: 1, name: 1 }, Math.random, at(12)); n.greet(where)
  assert.ok(n.choices().some((c) => c[0].place === "food"), "noon: where to eat")
  const o = new Mind(person, person.name, book, {}, Math.random, at(23)); o.greet(where)
  for (let i = 0; i < 30; i++) { assert.ok(!o.choices().some((c) => c[0].intent === "weather"), "no talk of nice weather at night"); o.reply({ intent: "joke" }, where) }
}
// Standing at a sight, the player can ask what it is.
{
  const [x, z] = PLACES.fountain[0], m = new Mind(person, person.name, book, {}, Math.random, at(15)); m.greet({ x: x + 5, z })
  const here = m.choices().find((c) => c[0].intent === "about"); assert.ok(here, "asks about the fountain"); assert.equal(here[0].place, "fountain")
  assert.equal(texts(m.reply(here[0], { x: x + 5, z, yaw: 0 }).lines), texts([book.say[person.voice].a_fountain[0]]))
}
// Follow-ups come from the answer: after a joke a laugh, after directions a thank-you, after "how are you" good or bad.
{
  const m = new Mind(person, person.name, book, {}, Math.random, at(15)); m.greet(where)
  m.reply({ intent: "joke" }, where); assert.ok(m.choices().some((c) => c[0].intent === "laugh"), "laughs at the joke")
  const r = m.reply({ intent: "place", place: "pharmacy" }, where); assert.ok(r.place?.name, "points the way"); assert.ok(m.choices().some((c) => c[0].intent === "thanks"), "thanks after directions")
  m.reply({ intent: "how" }, where); assert.deepEqual(m.choices().map((c) => c[0].intent), ["good", "bad", "bye"])
  const good = texts(m.reply({ intent: "good" }, where).lines); assert.ok(book.say[person.voice].good.some((l) => good.includes(l[1])), "glad to hear it")
}
// A question they asked back gets a real answer, not "Áno."
{
  const m = new Mind(person, person.name, book, {}, Math.random, at(15)); m.greet(where)
  for (let i = 0; i < 6 && !m.asked; i++) m.reply({ intent: ["see", "history", "joke"][i % 3] }, where)
  assert.equal(m.asked, "q_first"); const [yes, no] = m.choices(); assert.equal(yes[1][1], "Áno, som tu prvýkrát."); assert.equal(no[1][1], "Nie, už som tu bol.")
  assert.equal(texts(m.reply(yes[0], where).lines), texts(book.say[person.voice].q_first_yes))
}
// Their own story can be closed with the player's own last line.
{
  const m = new Mind(person, person.name, book, {}, Math.random, at(15)); m.greet(where)
  const t = person.talk.findIndex((d) => d.length > 2); m.reply({ intent: "own", topic: t }, where)
  assert.ok(m.choices().some((c) => c[0].intent === "ownend" && c[1][1] === person.talk[t].at(-1)[2]), "closes their story")
}
// What was asked stays in memory: next time other things are offered first, and a repeat is noticed.
{
  const memory = {}, m = new Mind(person, person.name, book, memory, Math.random, at(15)); m.greet(where)
  const asked = m.choices().slice(0, -1).map((c) => { m.reply(c[0], where); return key(c) })
  const again = new Mind(person, person.name, book, JSON.parse(JSON.stringify(memory)), Math.random, at(15)); again.greet(where)
  const now = again.choices().slice(0, -1).map(key); assert.ok(now.filter((k) => asked.includes(k)).length <= 1, `${asked} / ${now}`)
  const old = asked.find((k) => /^(see|history|eat|drink|from|job|p_)/.test(k))
  if (old) { const r = again.reply(old.startsWith("p_") ? { intent: "place", place: old.slice(2) } : { intent: old }, where); assert.ok(book.say[person.voice].recall.some((l) => l[1] === r.lines[0][1]) || old.startsWith("p_"), "remembers being asked") }
}
// Quests add choices that depend on their state, with their own answers and follow-ups.
{
  const state = { step: 0 }
  const remove = dialogue.addChoices(first, (ctx) => {
    assert.equal(ctx.person, first); assert.equal(typeof ctx.hour, "number"); assert.ok(ctx.asked instanceof Set); assert.ok(ctx.memory)
    return state.step === 0 ? [{ id: "q.key", text: ["Nenašli ste kľúč?", "Nenašiel si kľúč?"], reply: ["[surprise] Kľúč? Ležal pri fontáne.", "Dal{|a} som ho do infocentra."], pick: (c) => { state.step = 1; c.memory.questKey = 1 }, then: [{ id: "q.key.thanks", text: "Ďakujem!", reply: ["[joy] Rado sa stalo."], end: true }] }] : []
  })
  const memory = {}, m = new Mind(person, person.name, book, memory, Math.random, at(15)); m.greet(where)
  const list = m.choices(), q = list.find((c) => c[0].quest); assert.ok(q, "quest choice shown"); assert.equal(q[1][1], book.manner[person.voice] === "ty" ? "Nenašiel si kľúč?" : "Nenašli ste kľúč?"); assert.ok(list.length <= 4)
  const r = m.reply(q[0], where); assert.deepEqual(r.lines[0], ["", "Kľúč? Ležal pri fontáne.", "surprise"]); assert.equal(r.lines[1][1], person.voice[0] === "F" ? "Dala som ho do infocentra." : "Dal som ho do infocentra.")
  assert.equal(state.step, 1); assert.equal(memory.questKey, 1); assert.ok(memory.asked.includes("q.key"))
  const next = m.choices(); assert.ok(next.some((c) => c[0].quest?.id === "q.key.thanks"), "quest follow-up"); assert.ok(!next.some((c) => c[0].quest?.id === "q.key"), "gated by state")
  assert.equal(m.reply(next.find((c) => c[0].quest)[0], where).over, true, "quest can end the talk")
  const other = Object.values(book.people)[1], n = new Mind(other, other.name, book, {}, Math.random, at(15)); state.step = 0; n.greet(where); assert.ok(!n.choices().some((c) => c[0].quest), "only for that person")
  remove(); const o = new Mind(person, person.name, book, {}, Math.random, at(15)); o.greet(where); assert.ok(!o.choices().some((c) => c[0].quest), "removed")
  dialogue.clear()
}
// Facing south (+z) from the origin: east is on the left hand.
const fountain = PLACES.fountain[0]; for (const [x, z, yaw, way] of [[fountain[0], fountain[1] - 50, 0, "ahead"], [fountain[0], fountain[1] + 50, 0, "back"], [fountain[0] - 50, fountain[1], 0, "left"], [fountain[0] + 50, fountain[1], 0, "right"]]) assert.equal(direction("fountain", x, z, yaw).way, way)
// Long conversations with everybody, at every hour: always choices, always an answer in their own voice.
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const moods = new Set(JSON.stringify(book).match(/"(joy|laugh|sad|sigh|angry|fear|surprise|tender|shy|calm)"\]/g)); assert.ok(moods.size >= 8, "spoken with feeling")
for (const [id, person] of Object.entries(book.people)) for (let run = 0; run < 6; run++) {
  const memory = {}, m = new Mind(person, book.names[person.voice][run % 4][0], book, memory, rnd, at((run * 5) % 24)), [x, z] = PLACES[["fountain", "nicholas", "column", "theatre", "stop", "gate"][run]][0], ctx = { x: x + 3, z: z + 3, yaw: 1 }
  for (const l of m.greet({ rode: run === 1, ran: run === 2, ...ctx })) assert.ok(l?.[1], id)
  for (let k = 0; k < 40; k++) {
    const list = m.choices(); assert.ok(list.length >= 3 && list.length <= 4, `${id} ${list.length}`); for (const [, l] of list) assert.match(l[0], /^(M1[0-9a-f]{8})?$/); assert.ok(list.every((c) => c[1][1]), "every choice has words")
    assert.equal(new Set(list.map((c) => c[1][1])).size, list.length, "choices differ")
    const r = m.reply(list[Math.floor(rnd() * (list.length - 1))][0], ctx)
    assert.ok(r.lines.length && r.lines.every((l) => l && l[1] && (l[0] === "" || l[0].startsWith(person.voice))), `${id} ${JSON.stringify(r.lines)}`)
  }
  assert.ok(memory.asked.length > 10, "remembers what was talked about")
}
// Every recording the book names exists; lines without one are shown as subtitles until voices.py speaks them.
const all = [...new Set(JSON.stringify(book).match(/[MF]\d[0-9a-f]{8}/g))], missing = all.filter((k) => !existsSync(new URL(`../dist/city/assets/voices/${k}.mp3`, import.meta.url)))
const silent = JSON.stringify(book).match(/\[""/g)?.length || 0
if (missing.length) console.log("recordings missing:", missing.length); if (!process.env.PARTIAL) assert.equal(missing.length, 0)
console.log(`Conversation tests passed (${all.length} spoken lines, ${silent} still to be spoken)`)
