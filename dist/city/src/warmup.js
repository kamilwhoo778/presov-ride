// Behind the main menu, everything that play would otherwise build, fetch, upload or compile the first time it is
// needed: a full pool of buses, the phones in people's hands, the street sounds, and every shader program the city,
// the people, the vehicles and the interiors (Interiors.buildAll) draw with. After this nothing new is made in play.

// Most vehicles on the road at once: Transit.update launches only while fewer than three drive.
export const ON_ROAD = 3

// A step switches the view to a set of programs that play may need and returns its undo.
export const plain = () => () => {}

// rooms: the promise of Interiors.buildAll(). The city compiles while the interiors are still being built; then each
// step compiles with them in place. Put the step with most programs first (the talk blur needs a depth version of
// every material besides its own), so that the driver gets the largest batch to compile in parallel.
// show(share): 0..1 of the whole warm-up.
export async function warmUp({ app, rooms, transit, crowd, sound, quests, steps = [plain], show = () => {} }) {
  const t0 = performance.now(), dev = app.graphicsDevice, before = dev.shaders.length, report = { parallel: !!dev.extParallelShaderCompile, steps: [] }
  const fetched = Promise.all([sound.prefetch(), quests?.load(crowd)])
  for (const kind of [true, false]) {
    const pool = transit.pool[kind]
    while (pool.length < ON_ROAD) { const v = transit.build(kind); v.root.enabled = false; pool.push(v) }
  }
  for (const p of crowd.list) if (p.role === "phone") crowd.handset(p)
  const all = 1 + steps.length
  report.steps.push(await pass(app, plain, (k) => show((k / all) * 0.98)))
  await rooms
  report.rooms = Math.round(performance.now() - t0)
  for (let i = 0; i < steps.length; i++) report.steps.push(await pass(app, steps[i], (k) => show(((1 + i + k) / all) * 0.98)))
  await fetched
  show(1)
  return { ...report, ms: Math.round(performance.now() - t0), programs: dev.shaders.length - before }
}

// One step: switch, compile, switch back. Returns its times and how many programs it added.
export async function pass(app, step, progress = () => {}) {
  const dev = app.graphicsDevice, n = dev.shaders.length, undo = await step()
  try { return { ...(await compile(app, progress)), programs: dev.shaders.length - n } } finally { undo() }
}

// Shows every entity and every mesh to every camera, the sun's shadow cascades included, lets the engine compile what
// that needs (app.precompile: all programs are handed to the driver at once and polled with
// KHR_parallel_shader_compile where it exists), then draws it once so that textures and vertex layouts reach the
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
