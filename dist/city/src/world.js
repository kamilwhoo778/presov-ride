// Today's city rebuilt from 1 km packs of 128 m tiles: the runtime seam of the whole-city plan, behind ?world=packs.
// tools/city/world/tiles.py --city writes the packs from city.json. Each record sits in one tile as [n, record], n being
// its place in its list, so the lists come back whole and in the same order. Engine-free: Node tests run it.
export async function loadWorld(base, json) {
  const manifest = await json(base + "manifest.json")
  return assemble(manifest, await Promise.all(Object.values(manifest.packs).map((p) => json(base + p.file))))
}

// The city object as city.json has it, from the manifest (layout, whole-area records, list sizes) and its packs.
export function assemble(manifest, packs) {
  if (manifest.format !== "city" || manifest.version !== 1) throw new Error(`world: unknown pack format ${manifest.format} ${manifest.version}`)
  const lists = {}
  for (const [kind, n] of Object.entries(manifest.totals)) lists[kind] = new Array(n)
  for (const pack of packs) for (const tile of Object.values(pack.tiles)) for (const [kind, records] of Object.entries(tile)) for (const [n, r] of records) lists[kind][n] = r
  for (const [kind, list] of Object.entries(lists)) for (let i = 0; i < list.length; i++) if (list[i] === undefined) throw new Error(`world: ${kind} ${i} is missing`)
  const city = {}
  for (const [key, how] of Object.entries(manifest.layout)) city[key] = how === "core" ? manifest.core[key] : how === "list" ? lists[key] : Object.fromEntries(how.map((s) => [s, lists[`${key}.${s}`]]))
  return city
}
