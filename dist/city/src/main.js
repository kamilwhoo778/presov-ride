import * as pc from "../lib/playcanvas.min.mjs"
import { buildCity } from "./buildings.js"
import { World } from "./collision.js"
import { Materials } from "./materials.js"
import { createApp, View, addCollector, addInstances } from "./render.js"
import { Collector } from "./geometry.js"
import * as props from "./props.js"
const params = new URLSearchParams(location.search)
const app = await createApp(document.getElementById("view"))
const view = new View(app, params.get("q") || "high"), mats = new Materials(app)
const [city] = await Promise.all([fetch("./data/city.json").then((r) => r.json()), mats.load("./assets/tex"), view.loadSky("./assets/tex")])
const world = new World(city), atlas = props.signAtlas(), mesh = buildCity(city, { sign: atlas.sign })
mats.signs(atlas.canvas)
addCollector(app, mesh, mats)
addProps()
function addProps() {
  const c = new Collector(4096), spots = props.place(city, world), trees = props.trees(), kit = props.furniture()
  props.monuments(c, world)
  addCollector(app, c, mats)
  for (const [mat, m] of [["paint", props.markings(city)], ["metal", spots.wires], ["cloth", props.fallen(city.trees.filter((t) => !t[2]).map((t) => [t[0], t[1], 3.2, 26]).concat([[60, 100, 30, 500], [10, 60, 25, 300]]))]]) addInstances(app, m, mats.get(mat), new Float32Array(props.matrix(0, 0, 0)), false)
  const kinds = { ...trees, bench: kit.bench, lamp: kit.lamp, "globe-lamp": kit.globe, bin: kit.bin, bollard: kit.bollard, cafe: kit.cafe }
  for (const [kind, list] of Object.entries(spots.items)) for (const [part, m] of Object.entries(kinds[kind])) addInstances(app, m, mats.get(part === "leaf" ? "tree" : part === "wood" && trees[kind] ? "bark" : part), new Float32Array(list), part !== "lamp")
}
app.on("update", () => app.graphicsDevice.scope.resolve("uTime").setValue(performance.now() / 1000))
app.start()
window.lab = { app, view, mats, city, world, look(x, y, z, tx, ty, tz) { view.camera.setPosition(x, y, z); view.camera.lookAt(tx, ty, tz) } }
lab.look(60, 1.7, 100, 25, 14, 35)
window.ready = true
