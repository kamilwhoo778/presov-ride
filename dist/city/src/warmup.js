// Under the loading screen, everything that play would otherwise build, fetch, upload or compile the first time it is
// needed: a full pool of buses, the phones in people's hands, the street sounds, and every shader
// program the city, the people, the vehicles and the interiors (built by Interiors.buildAll) draw with. After this nothing new is made while playing.

// Most vehicles on the road at once: Transit.update launches only while fewer than three drive.
export const ON_ROAD = 3

// show(phase, share): phase "shaders" | "sounds", share 0..1 of that phase.
// variants: functions that switch the view to another set of programs it may need later and return an undo
// (the blurred background while talking, the next lower quality the automatic setting can drop to).
export async function warmUp({ app, transit, crowd, sound, quests, variants = [], show = () => {} }) {
  const t0 = performance.now(), dev = app.graphicsDevice, before = dev.shaders.length, report = { parallel: !!dev.extParallelShaderCompile, steps: [] }
  const fetched = Promise.all([sound.prefetch(), quests?.load(crowd)])
  for (const kind of [true, false]) {
    const pool = transit.pool[kind]
    while (pool.length < ON_ROAD) { const v = transit.build(kind); v.root.enabled = false; pool.push(v) }
  }
  for (const p of crowd.list) if (p.role === "phone") crowd.handset(p)
  const steps = [() => () => {}, ...variants]
  for (let i = 0; i < steps.length; i++) {
    const n = dev.shaders.length, undo = await steps[i]()
    const took = await compile(app, (k) => show("shaders", (i + k) / steps.length))
    undo()
    report.steps.push({ ...took, programs: dev.shaders.length - n })
  }
  show("sounds", 0)
  await fetched
  show("sounds", 1)
  return { ...report, ms: Math.round(performance.now() - t0), programs: dev.shaders.length - before }
}

// Shows every entity and every mesh to every camera, the sun's shadow cascades included, lets the engine compile what
// that needs (in parallel where the driver can), then draws it once so that textures and vertex layouts reach the
// graphics card. Everything is put back as it was.
export async function compile(app, progress = () => {}) {
  const woken = [], meshes = []
  // Parents come before their children, so a child's own switch is read once its parent is on.
  app.root.forEach((e) => { if (e.enabled === false) { e.enabled = true; woken.push(e) } })
  for (const r of app.root.findComponents("render")) for (const mi of r.meshInstances) { meshes.push([mi, mi.cull]); mi.cull = false }
  const tick = (k) => progress(k * 0.9)
  app.on("precompile:progress", tick)
  const t = performance.now(), took = {}
  try {
    await app.precompile({ frustumCulling: false })
    took.compile = Math.round(performance.now() - t)
    app.render()
    took.draw = Math.round(performance.now() - t - took.compile)
  } finally {
    app.off("precompile:progress", tick)
    for (const [mi, cull] of meshes) mi.cull = cull
    for (let i = woken.length - 1; i >= 0; i--) woken[i].enabled = false
  }
  progress(1)
  return took
}
