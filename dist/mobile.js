// Pointer capture keeps each thumb independent from camera drags.
function mountRideControls() {
  const stick = $("stick"),
    knob = $("knob"),
    auto = $("cruise")
  const pointers = new Map()
  let latched = false,
    steering = null
  function lock(value) {
    latched = value
    auto.classList.toggle("on", value)
    auto.setAttribute("aria-pressed", String(value))
    keys.cruise = value
  }
  function steerMove(e) {
    if (e.pointerId !== steering) return
    let b = stick.getBoundingClientRect(),
      dx = clamp((e.clientX - b.left - b.width * 0.5) / (b.width * 0.36), -1, 1)
    let u = max(0, (abs(dx) - 0.085) / 0.915)
    keys.axis = Math.sign(dx) * (0.3 * u + 0.7 * u * u)
    knob.style.transform = "translateX(" + dx * 63 + "%)"
  }
  function center() {
    steering = null
    keys.axis = 0
    stick.classList.remove("held")
    knob.style.transform = ""
  }
  stick.onpointerdown = (e) => {
    if (steering !== null) return
    steering = e.pointerId
    stick.setPointerCapture(steering)
    stick.classList.add("held")
    steerMove(e)
  }
  stick.onpointermove = steerMove
  stick.onpointerup =
    stick.onpointercancel =
    stick.onlostpointercapture =
      (e) => {
        if (steering === e.pointerId) center()
      }
  function sync() {
    for (let id of ["gas", "brake"]) {
      let active = [...pointers.values()].includes(id)
      keys[id] = active
      $(id).classList.toggle("down", active)
    }
    if (keys.brake) lock(false)
  }
  for (let id of ["gas", "brake"]) {
    let btn = $(id)
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, id)
      sync()
      if (paused) setPause(false)
    }
    btn.onpointerup =
      btn.onpointercancel =
      btn.onlostpointercapture =
        (e) => {
          pointers.delete(e.pointerId)
          sync()
        }
  }
  auto.onclick = () => {
    if (!keys.brake) lock(!latched)
    if (latched) setPause(false)
  }
  function release() {
    center()
    pointers.clear()
    sync()
    lock(false)
    ptr.clear()
    keys = {}
  }
  for (let name of ["blur", "pagehide", "orientationchange"])
    window.addEventListener(name, release)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) release()
  })
  document.addEventListener("keydown", (e) => {
    if (["s", "ArrowDown"].includes(e.key)) lock(false)
  })
  for (let id of ["pause", "reset", "bike", "skate", "help", "tune", "trace"])
    $(id).addEventListener("click", release, true)
  $("advanced").onchange = (e) =>
    document.body.classList.toggle("tools", e.target.checked)
  $("portrait").onclick = () => changeCam(mode === 4 ? 1 : 4)
  if (matchMedia("(any-pointer:coarse),(max-width:950px)").matches) changeCam(1)
}
