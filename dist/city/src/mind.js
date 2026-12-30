// What people of the street say back to the choices the player picks. No engine here, so it can be tested on its own.
const { hypot, atan2, abs, PI } = Math
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI))

// Places people can point to. Some have several branches, the nearest one counts.
export const PLACES = {
  fountain: [[73, 118, "Neptúnova fontána"]], nicholas: [[13, 15, "Konkatedrála sv. Mikuláša"]], hall: [[16, 116, "Mestská radnica"]], cathedral: [[238, 464, "Katedrála sv. Jána Krstiteľa"]],
  palace: [[71, 20, "Rákócziho palác"]], lutheran: [[6, -34, "Evanjelický kostol Svätej Trojice"]], column: [[-14.5, -123, "Mariánske súsošie"]], synagogue: [[-148, -197, "Ortodoxná synagóga"]],
  theatre: [[163, 221, "Divadlo Jonáša Záborského"], [127, 371, "Divadlo Viola"]],
  pharmacy: [[245, 371, "Vaša Lekáreň"], [-43, -128, "Arnika"], [138, 164, "Lekáreň u Zlatého orla"], [84, 32, "Dr. Max"], [-40, -227, "Lekáreň svätého Mikuláša"]],
  bank: [[109, 96, "bankomat"], [63, 173, "VÚB banka"], [-43, -131, "Tatra banka"], [79, -39, "ČSOB"], [167, 309, "bankomat"], [106, 231, "Fio banka"], [215, 395, "Tatra banka"], [153, 184, "365.bank"], [-44, -246, "Slovenská sporiteľňa"]],
  cafe: [[49, 152, "Jimmey's coffee & drinks"], [7, 93, "Cukráreň MILY"], [-23, 46, "PreShow Coffee"], [132, 34, "Caffé Trieste"], [-45, -97, "Christiania"], [112, 205, "Káva na bajku"], [149, 312, "APERIO Cafe & bar"], [256, 349, "Božský Oráč"], [-76, -302, "Kumšt Café"]],
  food: [[32, 154, "Šarišská chiža u Kľúčika"], [120, 249, "Pomodoro"], [-38, -9, "Soupculture"], [43, -60, "Reštaurácia Kolégium"], [-40, -202, "Borsalino"], [200, 260, "Mea Culpa"], [113, 353, "Via Magna"], [-63, -269, "La Cucaracha"], [25, 127, "Kvadrat Sushi & Pizza"]],
  ice: [[-7, 74, "Moritz Eis"], [175, 248, "LUSSO Gelato"], [-41, -30, "Zmrzlina Croatia"], [209, 315, "Veliovič"]],
  stop: [[189.5, 290.9, "Na Hlavnej"], [154, 256.2, "Na Hlavnej"], [-19.5, -213.3, "Trojica"], [9.5, -98.6, "Trojica"]],
  gate: [[-161, 192, "Floriánova brána"]], toilet: [[-13, 125, ""], [118, 205, ""], [122, 203, ""]], info: [[37, 143, "Turistické informačné centrum"]],
}
// Which way a place lies for someone at (x, z) facing yaw, and how far.
export function direction(place, x, z, yaw) {
  const [px, pz, name] = PLACES[place].map((p) => [...p, hypot(p[0] - x, p[1] - z)]).sort((a, b) => a[3] - b[3])[0], d = hypot(px - x, pz - z), off = wrap(atan2(px - x, pz - z) - yaw)
  return { name, d, at: [px, pz], way: abs(off) < 0.8 ? "ahead" : abs(off) > 2.35 ? "back" : off > 0 ? "left" : "right", far: d < 40 ? "d0" : d < 130 ? "d1" : d < 280 ? "d2" : d < 480 ? "d3" : "d4" }
}

// Choices other modules add, such as quests: dialogue.addChoices(personId, fn). See API.md.
const ADDED = []
export const dialogue = {
  addChoices(person, fn) { const e = [person, fn]; ADDED.push(e); return () => { const i = ADDED.indexOf(e); if (i >= 0) ADDED.splice(i, 1) } },
  clear() { ADDED.length = 0 },
}

const SIGHTS = ["fountain", "nicholas", "hall", "cathedral", "palace", "lutheran", "column", "synagogue", "theatre", "gate"]
const TOPICS = ["how", "name", "from", "job", "see", "history", "eat", "drink", "weather", "bus", "trolley", "joke", "dialect", "football", "kosice", "love_city", "music", "plans", "likes"]
const WAYS = ["p_fountain", "p_nicholas", "p_cathedral", "p_palace", "p_column", "p_cafe", "p_food", "p_ice", "p_stop", "p_pharmacy", "p_bank", "p_toilet", "p_theatre", "p_synagogue", "p_info", "p_gate"]
// What naturally comes next after an answer.
const THEN = {
  how: ["job", "from"], name: ["from", "job"], from: ["love_city", "job"], job: ["job_like", "plans"], job_like: ["from", "likes"], likes: ["music", "plans"], plans: ["love_city", "p_cafe"],
  love_city: ["kosice", "see"], kosice: ["football", "dialect"], football: ["kosice"], dialect: ["joke"], joke: ["laugh", "dialect"], laugh: ["joke"],
  see: ["p_nicholas", "p_palace", "history"], history: ["p_column", "see"], eat: ["p_food", "drink"], drink: ["music", "p_food"], music: ["drink"],
  bus: ["p_stop", "trolley"], trolley: ["bus"], weather: ["plans", "p_ice"], good: ["see", "plans"], bad: ["joke", "p_cafe"], family: ["likes"],
  p_food: ["eat"], p_cafe: ["p_ice"], p_ice: ["p_cafe"], p_stop: ["bus"], p_nicholas: ["history"], p_palace: ["history"], p_fountain: ["history"], p_theatre: ["drink"],
}
// Topics that a person remembers from an earlier talk and says so.
const RECALL = /^(a_|p_|own)|^(see|history|eat|drink|music|kosice|football|love_city|trolley|dialect|from|job|plans|likes)$/
const HELLO = /^(Dobrý deň|Dobrý večer|Ahoj|Čau|Zdravím)/
const SHRUG = new Set(["unknown"]), SMILE = new Set(["joke", "laugh", "dialect", "good", "kosice"])
// Moods that stay for a while and colour what follows.
const MOOD = { joke: "joy", laugh: "joy", bad: "tender" }
// After these they may ask something back.
const CURIOUS = new Set(["name", "from", "job", "see", "history", "eat", "drink", "weather", "bus", "trolley", "joke", "dialect", "football", "kosice", "love_city", "music", "about", "own", "good", "likes", "plans"])

// One person's side of a conversation: what they say back, what they ask, what they remember.
export class Mind {
  constructor(person, name, book, memory = {}, random = Math.random, clock = () => new Date()) {
    Object.assign(this, { person, name, book, memory, random, clock, manner: book.manner[person.voice], lines: book.say[person.voice], used: new Set(), asked: null, turns: 0, count: {}, at: {} })
    this.who = Object.keys(book.people).find((k) => book.people[k] === person)
    this.female = person.voice[0] === "F"; memory.asked ??= []
  }
  // A line on the subject, in shuffled order: nothing is said again before everything else has been.
  pick(key) {
    const l = this.lines[key]; if (l.length === 1) return l[0]
    let c = this.count[key]; if (!c?.length) { const last = this.said?.[key]; c = this.count[key] = l.map((_, i) => i).sort(() => this.random() - 0.5); if (c[0] === last) c.push(c.shift()) }
    const i = c.shift(); (this.said ??= {})[key] = i; return l[i]
  }
  get hour() { return this.clock().getHours() }
  // The sight the player stands at, if any.
  get near() { const { x, z } = this.at; if (x === undefined) return null; const k = SIGHTS.find((s) => direction(s, x, z, 0).d < 60); return k || null }
  // What a quest choice can see. See API.md.
  context() { const m = this.memory; return { person: this.who, name: this.name, manner: this.manner, female: this.female, memory: m, asked: new Set(m.asked), met: m.met || 0, hour: this.hour, near: this.near, x: this.at.x, z: this.at.z } }
  // A line written by another module: "[mood] text", {man|woman}.
  text(s) { s = s.replace(/\{(.*?)\|(.*?)\}/g, (_, a, b) => (this.female ? b : a)); const m = /^\[(\w+)\] /.exec(s); return m ? ["", s.slice(m[0].length), m[1]] : ["", s] }
  remember(k) { const a = this.memory.asked; if (!a.includes(k)) { a.push(k); if (a.length > 80) a.shift() } }
  greet({ rode, ran, x, z } = {}) {
    this.at = { x, z }
    const again = this.memory.met > 0; this.memory.met = (this.memory.met || 0) + 1
    if (this.memory.rude) { this.memory.rude = 0; this.sore = true; this.feeling = "angry"; return [this.pick("grudge")] }
    const h = this.hour, time = h < 5 || h >= 22 ? "g_night" : h < 10 ? "g_morning" : h >= 18 ? "g_evening" : null
    return [again ? this.pick("again") : rode ? this.pick("rode") : ran ? this.pick("ran") : time ? this.pick(time) : this.person.greet[Math.floor(this.random() * this.person.greet.length)]]
  }
  // Returns { lines, over, place, shrug, smile, feeling }.
  reply(told, ctx = {}) {
    if (ctx.x !== undefined) this.at = ctx
    const out = this.answer(told, ctx); this.feeling = MOOD[told.intent] || (this.feeling && this.random() < 0.5 ? this.feeling : null); out.feeling = this.feeling; out.intent = told.intent
    return out
  }
  answer(told, ctx) {
    if (told.quest) return this.quest(told.quest)
    let { intent } = told; if (!this.asked && (intent === "yes" || intent === "no")) intent = "good"
    const say = (...k) => ({ lines: k.map((x) => this.pick(x)), smile: SMILE.has(intent), shrug: SHRUG.has(intent) }), asked = this.asked
    const key = intent === "place" ? "p_" + told.place : intent === "own" || intent === "ownend" ? intent + told.topic : intent === "about" ? "a_" + told.place : intent
    const before = !this.used.has(key) && this.memory.asked.includes(key) && RECALL.test(key)
    this.turns++; this.asked = null; this.then = null; this.used.add(key); this.last = key; this.remember(key)
    let out
    if ((intent === "yes" || intent === "no") && asked) return say(`${asked}_${intent}`)
    if (intent === "bye") return { lines: [this.person.bye], over: true, wave: true }
    if (intent === "place") { const w = direction(told.place, ctx.x, ctx.z, ctx.yaw), again = this.shown === told.place; this.shown = told.place; return { ...say(again ? "askagain" : "p_" + told.place, w.way, w.far), place: w } }
    if (intent === "about") out = say("a_" + told.place)
    else if (intent === "own") { const t = this.person.talk[told.topic].filter((l) => l[0] === 1); out = { lines: t.map((l) => l.slice(1)) } }
    else if (intent === "ownend") out = say("thanks")
    else if (intent === "name") { out = { lines: [(this.book.names[this.person.voice].find((n) => n[0] === this.name) || this.book.names[this.person.voice][0])[1], ...(this.memory.name ? [] : [this.pick("meet")])] }; this.memory.name = 1 }
    else if (intent === "job" || intent === "from") out = { lines: [this.person[intent]] }
    else if (intent === "bus") out = say(ctx.coming ? "buscome" : "bus")
    else out = say(this.lines[intent] ? intent : "unknown")
    if (before) out.lines.unshift(this.pick("recall"))
    if (intent === "how") this.asked = "how"
    // People are curious too: now and then they ask back.
    else if (this.turns % 2 === 0 && CURIOUS.has(intent)) { const q = ["q_first", "q_like", "q_food"].find((k) => !this.memory[k]); if (q) { this.memory[q] = 1; this.asked = q; out.lines.push(this.pick(q)) } }
    return out
  }
  // A choice added by another module.
  quest(c) {
    const x = this.context(), get = (v) => (typeof v === "function" ? v(x) : v)
    this.turns++; this.asked = null; this.used.add(c.id); this.last = c.id; this.remember(c.id)
    c.pick?.(x)
    const lines = (get(c.reply) || []).map((s) => this.text(s)); this.then = get(c.then) || null
    if (c.end) lines.push(this.person.bye)
    return { lines, over: !!c.end, wave: !!c.end }
  }
  // Three things worth saying now and goodbye: [what, spoken line].
  choices() {
    const hero = this.book.hero[this.manner], x = this.context(), h = x.hour
    const told = (k) => k === "here" ? { intent: "about", place: x.near } : k.startsWith("p_") ? { intent: "place", place: k.slice(2) } : { intent: k }
    const line = (k, t = told(k)) => [t, hero[k]], bye = line("bye")
    if (this.asked === "how") return [line("good"), line("bad"), bye]
    if (this.asked) return [line(this.asked + "_yes", { intent: "yes" }), line(this.asked + "_no", { intent: "no" }), bye]
    const list = [], keys = new Set(), texts = new Set()
    const add = (k, c) => { if (list.length >= 3 || !c || keys.has(k) || texts.has(c[1][1])) return; keys.add(k); texts.add(c[1][1]); list.push(c) }
    const mine = (c) => add(c.id, [{ quest: c }, ["", Array.isArray(c.text) ? c.text[this.manner === "ty" ? 1 : 0] : c.text]])
    const topic = (k) => { if (!this.used.has(k) && hero[k] && (k === "here" || k.startsWith("own") || this.lines[k] || k.startsWith("p_"))) add(k, k.startsWith("own") ? [{ intent: "own", topic: +k.slice(3) }, this.person.talk[+k.slice(3)][0].slice(1)] : line(k)) }
    // A question that opens with a greeting only fits as the first thing said.
    const ownTopic = (old) => { const i = this.person.talk.findIndex((d, i) => !this.used.has("own" + i) && (old || !this.memory.asked.includes("own" + i)) && (!this.turns || !HELLO.test(d[0][2]))); if (i >= 0) add("own" + i, [{ intent: "own", topic: i }, this.person.talk[i][0].slice(1)]) }
    for (const [who, fn] of ADDED) if (who === "*" || who === this.who) for (const c of fn(x) || []) mine(c)
    if (this.then) for (const c of this.then) mine(c)
    // What follows from the last answer.
    const last = this.last
    if (last?.startsWith("p_")) add("thanks", line("thanks"))
    const story = /^own(\d+)$/.exec(last || "")?.[1], talk = story && this.person.talk[+story], end = talk?.length > 2 && talk.at(-1)[0] === 0 && talk.at(-1)
    if (end) add("ownend", [{ intent: "ownend", topic: +story }, end.slice(1)])
    for (const k of (last?.startsWith("a_") ? ["history", "see"] : THEN[last] || []).filter((k) => !this.used.has(k)).slice(0, 2)) topic(k)
    // Where we are, what time it is and who this is.
    if (x.near && !this.used.has("a_" + x.near) && this.lines["a_" + x.near]) add("here", line("here"))
    if (!this.turns) { if (!this.memory.name) topic("name"); else if (x.met > 1) topic("family") }
    if (h >= 6 && h < 10) topic("p_cafe"); else if (h >= 11 && h < 14) topic("p_food"); else if (h >= 18) topic("drink")
    ownTopic(false)
    // Then anything not talked about yet, this time or before.
    const pool = [...TOPICS, ...WAYS].filter((k) => !(k === "weather" && (h < 6 || h >= 21)))
    const fresh = (old) => pool.filter((k) => !this.used.has(k) && old === this.memory.asked.includes(k)).sort(() => this.random() - 0.5)
    for (const k of [...fresh(false), ...fresh(true)]) { if (list.length >= 3) break; topic(k) }
    if (list.length < 3) { ownTopic(true); this.used.clear() }
    while (list.length < 3) { const k = pool[Math.floor(this.random() * pool.length)]; topic(k) }
    return [...list, bye]
  }
}
