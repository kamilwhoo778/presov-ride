// Exercise the shader overrides against the bundled PlayCanvas version without loading the entire city.
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const path = require("node:path")
const { chromium } = require("playwright")

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
  try {
    const page = await browser.newPage()
    await page.route("http://localhost/**", async route => {
      const file = new URL(route.request().url()).pathname
      if (file === "/") return route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" })
      const body = await fs.readFile(path.join(__dirname, "../dist/city", file))
      return route.fulfill({ contentType: "text/javascript", body })
    })
    await page.goto("http://localhost/")
    const results = await page.evaluate(async () => {
      const pc = await import("/lib/playcanvas.min.mjs")
      const { createApp } = await import("/src/render.js")
      const { Materials, texture } = await import("/src/materials.js")
      const app = await createApp(document.querySelector("canvas"))
      const mats = new Materials(app)
      const tex = texture(app.graphicsDevice, 4, 4, new Uint8Array(64))
      mats.tex = { cobble_diff: tex, cobble_arm: tex, cobble_nor: tex, leaf: tex }
      const pavement = mats.surface("cobble", "cobble", 2.4, 1, 0.8, [0.35, 0.5, 0, 0], [1, 1, 1])
      const chunks = pavement.getShaderChunks(pc.SHADERLANGUAGE_GLSL)
      const leaves = mats.leaves(true)
      return {
        filtered: tex.mipmaps && tex.minFilter === pc.FILTER_LINEAR_MIPMAP_LINEAR && tex.anisotropy >= Math.min(8, app.graphicsDevice.maxAnisotropy),
        // Illustrated style (STYLE.md): matte paint, colour map only.
        matte: !pavement.normalMap && !pavement.glossMap && !pavement.aoMap && pavement.gloss < 0.3,
        wear: chunks.get("diffusePS").includes("pavementWet"), // the gloss chunk is no longer overridden (matte style)
        coverage: leaves.alphaToCoverage && leaves.alphaTest < 0.3
      }
    })
    for (const [feature, enabled] of Object.entries(results)) assert.ok(enabled, feature)
    console.log("Material tests passed", results)
  } finally { await browser.close() }
}
test().catch(error => { console.error(error); process.exitCode = 1 })
