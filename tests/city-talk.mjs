// People understand Slovak sentences, point the right way and always have a spoken answer.
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { understand, direction, Mind, PLACES } from "../dist/city/src/mind.js"
const book = JSON.parse(readFileSync(new URL("../dist/city/data/voices.json", import.meta.url)))
const cases = {
  "Kde je fontána?": "place:fountain", "ako sa dostanem ku katedrále": "place:cathedral", "Hľadám najbližšiu lekáreň": "place:pharmacy", "kde sa tu dá najesť": "place:food", "som hladný": "place:food", "kde su zachody": "place:toilet", "Kde majú dobrú kávu?": "place:cafe", "kde je zastavka trolejbusu": "place:stop",
  "Porozprávaj mi o fontáne": "about", "Kto postavil tú fontánu?": "about", "Čo je to za kostol?": "about", "Povedzte mi, kde je divadlo": "place:theatre", "Koľko máte rokov?": "age", "Som smutný": "sad", "Poraďte mi kaviareň": "place:cafe", "Ako sa vám žije v Prešove?": "love_city",
  "Kedy ide trolejbus?": "bus", "Ako sa máš?": "how", "jak še maš": "how", "Ako sa voláte?": "name", "odkiaľ si": "from", "Čo robíš?": "job", "povedz vtip": "joke", "Ďakujem pekne": "thanks", "si blbec": "rude", "Aké je počasie?": "weather", "páči sa ti tu?": "love_city",
  "Čo sa tu oplatí vidieť?": "see", "povedz mi niečo o histórii mesta": "history", "si skutočný človek?": "real", "dovidenia": "bye", "Fandíš Tatranu?": "football", "ahoj": "hello", "hrá sa tu niekde hudba?": "music", "bflm psvz": "unknown", "Kam idete?": "plans", "kde je najbližší bankomat": "place:bank", "prepáčte": "sorry", "haha to bolo dobré": "laugh",
}
for (const [text, want] of Object.entries(cases)) { const r = understand(text); assert.equal(r.intent === "place" ? "place:" + r.place : r.intent, want, text) }
assert.equal(understand("hej, prvýkrát", true).intent, "yes"); assert.equal(understand("Nie, bývam tu", true).intent, "no")
// Facing south (+z) from the origin: east is on the left hand.
const at = PLACES.fountain[0]; for (const [x, z, yaw, way] of [[at[0], at[1] - 50, 0, "ahead"], [at[0], at[1] + 50, 0, "back"], [at[0] - 50, at[1], 0, "left"], [at[0] + 50, at[1], 0, "right"]]) assert.equal(direction("fountain", x, z, yaw).way, way)
// Long random conversations with everybody.
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, texts = Object.keys(cases)
for (const [id, person] of Object.entries(book.people)) for (let run = 0; run < 6; run++) {
  const memory = {}, m = new Mind(person, book.names[person.voice][run % 4][0], book, memory, rnd)
  for (const l of m.greet({ rode: run === 1, ran: run === 2 })) assert.ok(l?.[1], id)
  for (let k = 0; k < 40; k++) {
    const list = m.choices(); assert.ok(list.length >= 3 && list.length <= 4, `${id} ${list.length}`); for (const [, l] of list) assert.match(l[0], /^M1[0-9a-f]{8}$/)
    assert.equal(new Set(list.map((c) => c[1][1])).size, list.length, "suggestions differ")
    const told = rnd() < 0.5 ? list[Math.floor(rnd() * (list.length - 1))][0] : understand(texts[Math.floor(rnd() * texts.length)], !!m.asked, m.own), r = m.reply(told, { x: 40, z: 60, yaw: 1 })
    assert.ok(r.lines.length && r.lines.every((l) => l && l[0].startsWith(person.voice)), `${id} ${JSON.stringify(told)}`)
  }
}
const all = [...new Set(JSON.stringify(book).match(/[MF]\d[0-9a-f]{8}/g))], missing = all.filter((k) => !existsSync(new URL(`../dist/city/assets/voices/${k}.mp3`, import.meta.url)))
if (missing.length) console.log("recordings missing:", missing.length); if (!process.env.PARTIAL) assert.equal(missing.length, 0)
console.log(`Conversation tests passed (${all.length} spoken lines)`)
