// Exercise the actual HUD and input manager without loading the 3D assets.
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const path = require("node:path")
const { chromium } = require("playwright")

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true })
    await page.route("http://localhost/**", async route => {
      const file = new URL(route.request().url()).pathname
      if (file.startsWith("/assets/")) return route.abort()
      const name = file === "/" ? "index.html" : file
      const type = name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css" : "text/javascript"
      const body = await fs.readFile(path.join(__dirname, "../dist/city", name), "utf8")
      await route.fulfill({ contentType: type, body: body.replace("./src/main.js", "./src/ui.js") })
    })
    await page.goto("http://localhost/")
    await page.evaluate(async () => {
      const { Input, UI } = await import("./src/ui.js")
      window.controls = new Input(document.querySelector("#view"))
      window.hudUI = Object.assign(Object.create(UI.prototype), { input: controls })
      document.getElementById("cover").remove()
      document.body.classList.add("loaded", "playing")
      hudUI.prompt({ label: "Vstať", bench: {} }, { x: 400, y: 240, z: 1 })
    })
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints })
    const state = () => page.evaluate(() => [controls.axes()[1], controls.on("ShiftLeft"), controls.pressed("TouchBell"), controls.look[0]])
    for (const [width, height] of [[1366,1024],[1180,820],[1024,768],[844,390],[568,320],[390,844],[320,568],[768,1024]]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      const boxes = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#where,#gear,#speed,#stick,#pads button,#pads span")].map(el => {
        const {left,top,right,bottom,width,height} = el.getBoundingClientRect()
        return [el.id || el.parentElement.id+"-text", {left,top,right,bottom,width,height}]
      })))
      const list = Object.entries(boxes)
      for (const [i,[id,b]] of list.entries()) {
        assert(b.left>=0 && b.top>=0 && b.right<=width && b.bottom<=height, JSON.stringify({width,id,b}))
        if (["gear","stick","do","run","orbit","bell"].includes(id)) assert(b.width>=44 && b.height>=44, id)
        for (const [other,r] of list.slice(i+1)) {
          const overlapX = Math.min(r.right,b.right)-Math.max(r.left,b.left)
          const overlapY = Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)
          assert(overlapX<=0 || overlapY<=0, JSON.stringify({width,id,other,overlapX,overlapY}))
        }
      }
      console.log(width,height,"layout passed")
    }
    const point = async (id, selector) => {
      const b = await page.locator(selector).boundingBox()
      return {id,x:b.x+b.width/2,y:b.y+b.height/2}
    }
    const stick = await point(1,"#stick"), bell = await point(2,"#bell"), view = {id:3,x:360,y:500}
    await touch("touchStart",[stick])
    assert.equal((await state())[0],0)
    stick.y-=36
    await touch("touchMove",[stick])
    const [axis,run] = await state()
    assert(axis>0 && axis<1 && !run, JSON.stringify(await state()))
    stick.y-=75
    await touch("touchMove",[stick])
    await touch("touchStart",[stick,bell])
    await page.evaluate(()=>{window.__ev=[];const c=document.querySelector("#view");for(const k of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"])c.addEventListener(k,e=>__ev.push(k+":"+e.pointerId+":"+e.pointerType));const el=document.elementFromPoint(360,500);__ev.push("at:"+(el&&(el.id||el.tagName)))})
    await touch("touchStart",[stick,bell,view])
    view.x+=35
    await touch("touchMove",[stick,bell,view])
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    console.log("DIAG",JSON.stringify(await page.evaluate(()=>__ev)))
    const [full,sprinting,ring,turn] = await state()
    assert(full>.99 && sprinting && ring && turn>0, JSON.stringify(await state()))
    await touch("touchCancel",[])
    assert.deepEqual((await state()).slice(0,2),[0,false])
    await page.tap("#run")
    assert.equal((await state())[1],true)
    await page.tap("#run")
    assert.equal((await state())[1],false)
    const runPad = await point(4, "#run")
    await touch("touchStart", [runPad])
    assert.equal((await state())[1], true)
    await page.waitForTimeout(300)
    await touch("touchEnd", [])
    assert.equal((await state())[1], false)
    await page.evaluate(()=>{controls.release();hudUI.prompt({label:"Sadnúť si",bench:{}})})
    assert.equal(await page.textContent("#action-label"),"Sadnúť")
    assert.equal(await page.textContent("#prompt-text"),"Sadnúť si")
    console.log("Analog input, three touches, sprint, cancellation and prompt passed")
  } finally { await browser.close() }
}
test().catch(error => { console.error(error); process.exitCode = 1 })
