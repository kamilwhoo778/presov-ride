function controls() {
  const panel = $("settings"),
    fps = $("fps")
  function input(label, obj, key, lo, hi, step) {
    let row = document.createElement("label"),
      control = document.createElement("input"),
      value = document.createElement("output")
    row.textContent = label
    control.type = "range"
    control.min = lo
    control.max = hi
    control.step = step
    value.textContent = control.value = obj[key]
    control.oninput = () => {
      obj[key] = +control.value
      value.textContent = control.value
    }
    row.append(control, value)
    $("sliders").append(row)
  }
  for (let a of [
    ["Sun elevation", "sunElevation", 4, 84, 1],
    ["Fog density", "fogDensity", 0, 0.05, 0.001],
    ["Exposure", "exposure", 0.4, 1.8, 0.01],
    ["Bloom threshold", "bloomThreshold", 0.5, 6, 0.05],
    ["Speed FOV", "motionBlurStrength", 0, 1, 0.05],
    ["Wetness", "wetnessFactor", 0, 1, 0.01],
  ])
    input(a[0], tuning, ...a.slice(1))
  for (let i = 0; i < 3; i++)
    input(
      "Shadow span " + (i + 1),
      tuning.shadowDistances,
      i,
      ...[
        [3, 9],
        [9, 18],
        [18, 46],
      ][i],
      1,
    )
  for (let a of [
    ["Spring N/m", "springStiffness", 11000, 26000, 250],
    ["Damping", "dampingRatio", 0.34, 1, 0.01],
    ["Lean gain", "leanGain", 0.4, 1.4, 0.05],
    ["Pitch gain", "pitchGain", 0.25, 1.25, 0.01],
    ["Rider response", "riderLeanResponse", 4, 18, 1],
    ["Cable damping", "secondaryDamping", 0.28, 1, 0.02],
    ["Max substeps", "maxSubsteps", 4, 16, 1],
  ])
    input(a[0], physics, ...a.slice(1))
  const heading = document.createElement("h3")
  heading.textContent = "Rider"
  $("sliders").prepend(heading)
  const first = $("sliders").children[1]
  for (const [name, key] of [
    ["Skin diffusion", "sssIntensity"],
    ["Pore detail", "microNormalStrength"],
    ["Sweat", "sweatAmount"],
    ["Dust", "dirtFactor"],
    ["Rain on rider", "wetnessFactor"],
    ["Hair motion", "hairWindStrength"],
    ["Expression", "expressionIntensity"],
    ["Jaw open", "speech"],
  ]) {
    input(
      name,
      characterConfig,
      key,
      0,
      key === "hairWindStrength" ? 2 : 1,
      0.01,
    )
    $("sliders").insertBefore($("sliders").lastElementChild, first)
  }
  $("tune").onclick = () => panel.showModal()
  $("lamps").checked = tuning.headlights
  $("lamps").onchange = (e) => (tuning.headlights = e.target.checked)
  $("planar").checked = tuning.reflections
  $("planar").onchange = (e) => (tuning.reflections = e.target.checked)
  $("engine").textContent = $("profile").textContent = renderer.software
    ? "Software preview · GPU controls require WebGL 2"
    : taa
      ? "WebGL 2 · HDR / TAA · adaptive resolution"
      : "WebGL · direct output"
  let frames = 0,
    total = 0
  let stableSeconds = 0,
    stamp = performance.now()
  return (dt) => {
    let now = performance.now()
    frames++
    total += (now - stamp) / 1000
    stamp = now
    if (total < 1) return
    let hz = frames / total
    total = frames = 0
    fps.textContent =
      Math.round(hz) +
      " FPS · " +
      poseState.material +
      " · " +
      Math.round(poseState.distance) +
      " m"
    if (taa && tuning.adaptive && !document.hidden) {
      stableSeconds = hz > 58 ? stableSeconds + 1 : 0
      if (hz < 48) quality = max(0.6, quality - 0.1)
      if (stableSeconds >= 5) {
        quality = min(1, quality + 0.05)
        stableSeconds = 0
      }
    }
  }
}
