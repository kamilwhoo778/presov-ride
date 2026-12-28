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
// Feelings, complaints, small talk and typing mistakes.
const more = { "si blbá": "rude", "nenávidím ťa": "rude", "Prečo hovoríš dookola pešo asi minútku?": "repeat", "stále to isté": "repeat", "si edgy": "edgy", "prečo si taká zlá": "edgy", "Hneváš sa na mňa?": "edgy", "zopakuj to": "sayagain", "čože?": "sayagain", "zasmej sa": "dolaugh", "zaspievaj niečo": "sing", "nahnevaj sa": "doangry", "zomrela mi babka": "death", "rozišla som sa s frajerom": "breakup", "mám dnes narodeniny": "birthday", "zajtra mám skúšku": "exam", "objímeš ma?": "hug", "máš frajera?": "partner", "máš psa?": "pets", "čo máš rád?": "likes", "o čom snívaš?": "dream", "povedz mi tajomstvo": "secret", "aký je zmysel života": "meaning", "nudím sa": "bored", "bojím sa": "fear", "som unavená": "tired", "bolí ma hlava": "sick", "som šťastná": "happy", "do you speak english?": "english", "koľko je dva plus dva": "math", "prečo?": "why", "včera som bol s kamarátmi v kine": "ack", "môj sused kúpil nové auto": "ack", "akú farbu má obloha?": "unknown", "kde je floriánova brána": "place:gate", "kde je fontna": "place:fountain", "ako sa voláž": "name", "prepáč": "sorry", "ty si debil": "rude", "mám ťa rada": "love", "si pekná": "nice", "kam mám ísť na pivo": "drink", "som smutná": "sad", "nikto ma nemá rád": "sad", "ako sa máš": "how", "Povedz vtip": "joke", "Kedy ide autobus": "bus" , "co robis?":"job", "daj mi pokoj":"edgy","ľúbim ťa":"love","máš deti?":"family","páčiš sa mi":"nice","čo si myslíš o Fico":"politics","kto je najlepší futbalista":"football","mám hlad":"place:food","chce sa mi čúrať":"place:toilet","idem domov":"bye","dobré ráno":"hello","čo tu robíš":"job","kde bývaš":"from","si pekný":"nice","chýbaš mi":"love","som tehotná":"happy" }
for (const [text, want] of Object.entries(more)) { const r = understand(text); assert.equal(r.intent === "place" ? "place:" + r.place : r.intent, want, text) }
// Asking the same thing over and over gives different words, insults end the talk only after two warnings, an apology is accepted.
{
  const person = Object.values(book.people)[0], m = new Mind(person, "X", book, {}, Math.random), where = { x: 40, z: 60, yaw: 1 }
  for (const q of ["Kde je lekáreň?", "bflm psvz?", "včera som bol s kamarátmi v kine", "prečo?"]) { let last = ""; for (let i = 0; i < 12; i++) { const t = m.reply(understand(q), where).lines.map((l) => l[1]).join(" "); assert.notEqual(t, last, q); last = t } }
  const rude = () => m.reply(understand("si blbec"), where)
  assert.equal(rude().over, false); assert.equal(rude().over, false); assert.ok(book.say[person.voice].forgive.some((l) => l[1] === m.reply(understand("prepáč"), where).lines[0][1])); assert.equal(rude().over, false); rude(); assert.equal(rude().over, true)
  const said = m.reply(understand("povedz vtip"), where).lines[0]; assert.ok(m.reply(understand("čože?"), where).lines.includes(said), "repeats the last answer")
  const moods = new Set(JSON.stringify(book).match(/"(joy|laugh|sad|sigh|angry|fear|surprise|tender|shy|calm)"\]/g)); assert.ok(moods.size >= 8, "spoken with feeling")
}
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
