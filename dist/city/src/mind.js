// What people of the street understand and what they answer. No engine here, so it can be tested on its own.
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
  toilet: [[-13, 125, ""], [118, 205, ""], [122, 203, ""]], info: [[37, 143, "Turistické informačné centrum"]],
}
export const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()

// Word beginnings that give a subject away. The number is how sure we can be.
const PLACE_WORDS = {
  fountain: "fontan neptun", nicholas: "mikulas konkatedral kostol", hall: "radnic", cathedral: "katedral krstitel greckokat", palace: "rakoci muze palac", lutheran: "evanjel", column: "mariansk stlp susos", synagogue: "synagog zidovsk", theatre: "divadl",
  pharmacy: "lekar liek", bank: "bank penaz", cafe: "kaviar kav cukrar kolac", food: "restaura najest hladny hladna jedl obed pizz papat", ice: "zmrzlin", stop: "zastavk", toilet: "wc zachod toalet vecko cik", info: "infocent informac turistick",
}
const RULES = [
  ["bye", 3, "dovidenia", "zbohom", "maj sa", "majte sa", "tak cau", "cau cau", "musim ist", "uz idem", "dobru noc", "cavko"], ["thanks", 3, "dakuj", "diky", "vdaka", "dik ", "dakujem"],
  ["rude", 4, "blbec", "blby", "hlup", "idiot", "debil", "kret", "sprost", "drz hub", "zavri", "skared", "smrad", "trap", "kokot", "pice", "pica", "kurv", "chuj", "do rit", "jeb", "sral", "hovno", "otrav"], ["sorry", 3, "prepac", "pardon", "ospravedl", "sorry", "mrzi ma"],
  ["love", 3, "lubim ta", "milujem", "rande", "frajer", "vydaj", "ozen", "si krasn", "ste krasn", "pobozk", "telefonne cislo", "pojdes so mnou"], ["nice", 2.6, "pekne ti to", "pekne vam", "si mil", "ste mil", "si super", "ste super", "si zlat", "ste zlat", "slusi", "paci sa mi tvoj", "paci sa mi vas", "dobry clovek", "sympat"],
  ["joke", 3, "vtip", "zartuj", "rozosmej", "nieco smiesne"], ["laugh", 2.5, "haha", "hehe", "dobre to bol", "to bolo dobre", "smiesne", "pobavil"], ["dialect", 3, "sarissk", "sarist", "narec", "vychodniar", "hutor", "po nasom", "zahutor"],
  ["name", 3, "ako sa vol", "volas", "volate", "tvoje meno", "vase meno", "kto si", "kto ste"], ["meet", 3, "volam sa", "moje meno", "ja som "], ["from", 3, "odkial", "si odtialto", "ste odtialto", "kde byvas", "kde byvate", "si z presova", "ste z presova"],
  ["job", 3, "co robis", "co robite", "pracuj", "praca", "robota", "zamestnan", "studuj", "zivis", "zivite", "povolan"], ["how", 3, "ako sa mas", "ako sa mate", "ako sa dari", "ako je", "jak se mas", "jak sa mas", "co je nove", "ako ide", "ako zijes", "jak se mace"],
  ["see", 2.4, "vidiet", "pamiat", "oplati", "odporuc", "pozriet", "zaujimav", "turist", "vylet", "navstiv"], ["history", 3, "histor", "kedysi", "minulost", "stredovek", "stary", "star", "caraff", "kto postavil", "vznik"],
  ["drink", 2.8, "pivo", "piva", "vino", "bar", "krcm", "vypit", "zabav", "vecer ist", "klub", "disko", "drink", "ist vecer"], ["eat", 2.6, "pirohy", "halusk", "typick jedl", "co si dat", "mam dat", "specialit", "ochutnat", "varia"],
  ["weather", 3, "pocas", "slnk", "prsat", "prsi", "dazd", "teplo", "zima", "vietor", "oblak", "pekne je", "krasne je"], ["time", 3, "kolko je hodin", "kolko hodin", "hodin", "cas ", "ktora je"],
  ["bus", 3, "kedy ide", "kedy pojde", "autobus", "mhd", "listok", "linka", "stvork", "osmick", "spoj", "kedy pride"], ["trolley", 2.7, "trolejbus", "trolej"], ["football", 3, "tatran", "futbal", "hadzan", "sport", "hokej"], ["kosice", 3, "kosic", "kosican", "bratislav"],
  ["money", 3, "peniaze", "plat ", "euro", "pozic", "drah", "zaplat", "drobn"], ["politics", 3, "politi", "vlad", "volb", "premier", "prezident", "primator", "fico"], ["family", 3, "rodin", "manzel", "deti", "vnuc", "mama", "otec", "brat ", "sestr"],
  ["real", 3, "skutocn", "robot", "umela", "npc", "pocitac", "je to hra", "v hre", "realn", "zivy", "si ai", "si clovek", "ste clovek", "chatbot"], ["music", 2.8, "hudb", "koncert", "spieva", "hras na", "kapel", "pesnick"], ["bike", 2.6, "bicyk", "bajk", "cyklo", "kolobezk"],
  ["age", 3.2, "kolko mas rokov", "kolko mate rokov", "kolko rokov", "aky si stary", "aka si stara", "vek "], ["sad", 3, "som smutn", "je mi smutno", "je mi zle", "mam zly den", "som sam", "nemam nikoho", "place mi"],
  ["love_city", 3, "sa ti zije", "sa vam zije", "paci sa ti", "paci sa vam", "radi tu", "rad tu", "rada tu", "zije sa", "ake je mesto"], ["plans", 3, "kam ides", "kam idete", "plany", "co robis dnes", "co budes", "co budete", "kam mas"], ["help", 3, "pomoc", "pomoz", "poradi", "porad", "mozem sa spytat", "mam otazk", "stratil"],
  ["bad", 2, "zle", "smutn", "nic moc", "unaven", "bolest", "boli ma", "nudim", "nepaci"], ["good", 1.8, "dobre", "super", "vyborne", "fajn", "skvel", "paradn", "krasn", "paci sa mi"], ["hello", 1.6, "ahoj", "cau", "dobry den", "dobry vecer", "nazdar", "servus", "zdrav", "cauko", "hey", "dobre rano", "hello", "cavte"],
]
const YES = /^(ano|hej|jasne|ta hej|ta ano|samozrejme|pravdaze|urcite|jo|no jasne|hej hej|ok|okej|yes|mhm|veru)\b/, NO = /^(nie|neni|ne|vobec|este nie|no nie|ani|nikdy|nope)\b/
const ABOUT = /\b(porozprav|povedz|povedat|hovor|co vies|co viete|co je|vies nieco|viete nieco|aky|aka|ake|star|histori|kto|kedy|preco|z ktoreho)/
const WHERE = /\b(kde|kadial|kam|cesta|dostan|najdem|hladam|blizk|najbliz|najst|porad|ukaz|smer|daleko)/

const SIGHTS = new Set(["fountain", "nicholas", "hall", "cathedral", "palace", "lutheran", "column", "synagogue", "theatre"])
// What a sentence is about: { intent, place }. Answers to a question just asked come first.
export function understand(text, asked, own = []) {
  const s = norm(text), padded = ` ${s} `
  if (!s) return { intent: "quiet" }
  const has = (w) => padded.includes(" " + w)
  if (asked) { if (NO.test(s)) return { intent: "no" }; if (YES.test(s) || /^som( tu| prv\w*| tu prv\w*)?$/.test(s)) return { intent: "yes" } }
  let place = null, long = 0, church = false
  for (const [k, words] of Object.entries(PLACE_WORDS)) for (const w of words.split(" ")) if (w.length > long && has(w)) { place = k; long = w.length; church = w === "kostol" }
  const where = WHERE.test(s)
  let best = null, sure = 0
  for (const [k, n, ...words] of RULES) { let v = 0; for (const w of words) if (has(w)) v = Math.max(v, n + w.length * 0.06); if (v > sure) { sure = v; best = k } }
  if (best === "rude") return { intent: "rude" }
  if (place && !where && ABOUT.test(s) && SIGHTS.has(place)) return { intent: "about", place, church }
  if (place && (where || !best || sure < 2.4)) return { intent: "place", place, church }
  // Topics only this person can talk about, recognised by the words of the question.
  const said = new Set(s.split(" ").filter((w) => w.length > 3).map((w) => w.slice(0, 5)))
  for (const [i, q] of own.entries()) { const need = norm(q).split(" ").filter((w) => w.length > 3).map((w) => w.slice(0, 5)), hit = need.filter((w) => said.has(w)).length; if (hit >= 2 && hit / need.length > 0.55) return { intent: "own", topic: i } }
  if (best) return best === "laugh" || best === "good" ? { intent: best } : { intent: best, place }
  if (YES.test(s)) return { intent: "good" }
  if (NO.test(s)) return { intent: "help" }
  return { intent: "unknown" }
}
// Which way a place lies for someone at (x, z) facing yaw, and how far.
export function direction(place, x, z, yaw) {
  const [px, pz, name] = PLACES[place].map((p) => [...p, hypot(p[0] - x, p[1] - z)]).sort((a, b) => a[3] - b[3])[0], d = hypot(px - x, pz - z), off = wrap(atan2(px - x, pz - z) - yaw)
  return { name, d, at: [px, pz], way: abs(off) < 0.8 ? "ahead" : abs(off) > 2.35 ? "back" : off > 0 ? "left" : "right", far: d < 40 ? "d0" : d < 130 ? "d1" : d < 280 ? "d2" : d < 480 ? "d3" : "d4" }
}

const TOPICS = ["how", "name", "from", "job", "see", "history", "eat", "drink", "weather", "bus", "trolley", "joke", "dialect", "football", "kosice", "love_city", "music"]
const WAYS = ["p_fountain", "p_nicholas", "p_cathedral", "p_palace", "p_column", "p_cafe", "p_food", "p_ice", "p_stop", "p_pharmacy", "p_bank", "p_toilet", "p_theatre", "p_synagogue", "p_info"]
const FOLLOW = { joke: "laugh", eat: "p_food", drink: "music", bus: "p_stop", trolley: "bus", see: "p_nicholas", history: "p_column", from: "love_city", job: "love_city", love_city: "kosice", football: "kosice", how: "weather" }
const SHRUG = new Set(["unknown", "time", "money", "politics"]), SMILE = new Set(["joke", "laugh", "nice", "love", "dialect", "good", "kosice", "meet"])

// One person's side of a conversation: what they say back, what they ask, what they remember.
export class Mind {
  constructor(person, name, book, memory = {}, random = Math.random) {
    Object.assign(this, { person, name, book, memory, random, manner: book.manner[person.voice], lines: book.say[person.voice], used: new Set(), asked: null, turns: 0, count: {}, anger: 0 })
    this.own = person.talk.map((t) => t[0][2])
  }
  pick(key) { const l = this.lines[key], n = (this.count[key] = (this.count[key] ?? -1) + 1); return l[(n + (this.memory.met || 0)) % l.length] }
  greet({ rode, ran } = {}) {
    const again = this.memory.met > 0; this.memory.met = (this.memory.met || 0) + 1
    if (this.memory.rude) { this.memory.rude = 0; return [this.pick("quiet")] }
    return [again ? this.pick("again") : rode ? this.pick("rode") : ran ? this.pick("ran") : this.person.greet[Math.floor(this.random() * this.person.greet.length)]]
  }
  // Returns { lines, over, place, shrug, smile }.
  reply(told, ctx = {}) {
    let { intent } = told; if (!this.asked && (intent === "yes" || intent === "no")) intent = "good"
    const say = (...k) => ({ lines: k.map((x) => this.pick(x)), smile: SMILE.has(intent), shrug: SHRUG.has(intent) }), asked = this.asked
    this.turns++; this.asked = null; this.used.add(intent === "place" ? "p_" + told.place : intent === "own" ? "own" + told.topic : intent === "about" ? "a_" + told.place : intent)
    // "That church" is the one nearby.
    if (told.church) told = { ...told, place: ["nicholas", "cathedral", "lutheran"].map((k) => [k, direction(k, ctx.x, ctx.z, 0).d]).sort((a, b) => a[1] - b[1])[0][0] }
    let out
    if ((intent === "yes" || intent === "no") && asked) return asked === "how" ? say(intent === "yes" ? "good" : "bad") : say(`${asked}_${intent}`)
    if (intent === "bye") return { lines: [this.person.bye], over: true, wave: true }
    if (intent === "place") { const w = direction(told.place, ctx.x, ctx.z, ctx.yaw); return { ...say("p_" + told.place, w.way, w.far), place: w } }
    if (intent === "about") out = say("a_" + told.place)
    else if (intent === "own") { const t = this.person.talk[told.topic].filter((l) => l[0] === 1); out = { lines: t.map((l) => l.slice(1)) } }
    else if (intent === "name") { out = { lines: [(this.book.names[this.person.voice].find((n) => n[0] === this.name) || this.book.names[this.person.voice][0])[1], ...(this.memory.name ? [] : [this.pick("meet")])] }; this.memory.name = 1 }
    else if (intent === "job" || intent === "from") out = { lines: [this.person[intent]] }
    else if (intent === "bus") out = say(ctx.coming ? "buscome" : "bus")
    else if (intent === "rude") { this.anger++; this.memory.rude = 1; out = { lines: [this.lines.rude[Math.min(1, this.anger - 1)]], over: this.anger > 1 } }
    else if (intent === "hello") out = this.turns < 2 ? say("help") : { lines: [this.person.greet[0]] }
    else out = say(this.lines[intent] ? intent : "unknown")
    if (intent === "how") this.asked = "how"
    // People are curious too: now and then they ask back.
    else if (!out.over && this.turns % 2 === 0 && !["unknown", "rude", "thanks", "place"].includes(intent)) { const q = ["q_first", "q_like", "q_food"].find((k) => !this.memory[k]); if (q) { this.memory[q] = 1; this.asked = q; out.lines.push(this.pick(q)) } }
    return out
  }
  // Up to four things worth saying now: [what, spoken line].
  choices() {
    const hero = this.book.hero[this.manner], line = (k) => [{ intent: k.startsWith("p_") ? "place" : k, place: k.startsWith("p_") ? k.slice(2) : undefined }, hero[k]]
    if (this.asked === "how") return [line("good"), line("bad"), line("joke"), line("bye")]
    if (this.asked) return [line("yes"), line("no"), line("bye")]
    const list = [], add = (x) => x && list.length < 3 && list.push(x), free = (a) => { const f = a.filter((k) => !this.used.has(k) && !list.some((l) => (l[0].place ? "p_" + l[0].place : l[0].intent) === k || l[1][1] === hero[k][1])); return f.length ? line(f[Math.floor(this.random() * f.length)]) : null }
    const last = [...this.used].pop(), next = FOLLOW[last]
    if (last?.startsWith("p_")) add(line("thanks")); else if (next && !this.used.has(next)) add(line(next))
    const own = this.person.talk.findIndex((_, i) => !this.used.has("own" + i)); if (own >= 0) add([{ intent: "own", topic: own }, this.person.talk[own][0].slice(1)])
    add(free(WAYS)); while (list.length < 3) { const t = free(TOPICS); if (t) add(t); else if (this.used.size > 6) this.used.clear(); else break }
    return [...list, line("bye")]
  }
}
