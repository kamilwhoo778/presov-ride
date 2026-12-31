// Today's city put back together from dist/city/data/world/ by world.js. Tests use it when WORLD=packs is set.
import fs from "node:fs"
import { assemble } from "../dist/city/src/world.js"

const data = new URL("../dist/city/data/", import.meta.url), read = (f) => JSON.parse(fs.readFileSync(new URL(f, data), "utf8"))
export function packedCity() {
  const manifest = read("world/manifest.json")
  return assemble(manifest, Object.values(manifest.packs).map((p) => read("world/" + p.file)))
}
