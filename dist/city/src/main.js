import * as pc from "../lib/playcanvas.min.mjs"
import { buildCity } from "./buildings.js"
import { World } from "./collision.js"
import { Materials } from "./materials.js"
import { createApp, View, addCollector } from "./render.js"
const params = new URLSearchParams(location.search)
const app = await createApp(document.getElementById("view"))
const view = new View(app, params.get("q") || "high"), mats = new Materials(app)
const [city] = await Promise.all([fetch("./data/city.json").then((r) => r.json()), mats.load("./assets/tex"), view.loadSky("./assets/tex")])
mats.map.set("sign", mats.get("paint"))
const world = new World(city)
addCollector(app, buildCity(city), mats)
app.start()
window.lab = { app, view, mats, city, world, look(x, y, z, tx, ty, tz) { view.camera.setPosition(x, y, z); view.camera.lookAt(tx, ty, tz) } }
lab.look(60, 1.7, 100, 25, 14, 35)
window.ready = true
