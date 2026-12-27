function linkage() {
  const forkBars = [],
    cables = []
  for (let side of [-1, 1]) {
    let upper = rod(fork, steel, V(), V(0, 1), 0.0125),
      lower = rod(fork, orange, V(), V(0, 1), 0.015, 0.019)
    forkBars.push({ side, upper, lower })
    // Reuse a low-poly chain of line segments to bend each cable under load.
    let pieces = Array.from({ length: 10 }, () =>
      rod(cycle, black, V(), V(0, 1), 0.003),
    )
    cables.push({ side, pieces })
  }
  const shock = rod(cycle, steel, V(), V(0, 1), 0.014),
    sleeve = rod(cycle, black, V(), V(0, 1), 0.023)
  const backPivot = V(0.025, 0.405, 0),
    rearLink = V(-0.16, 0.41, 0)
  return (s) => {
    let roll = skating ? 0 : s.lean
    root.position.y = s.height
    body.rotation.set(roll, 0, s.pitch, "ZXY")
    body.position.y = skating ? 0 : 0.019 * (1 - cos(roll))
    fork.rotation.y = -s.angle
    wheels[0].rotation.z = -s.rearSpin
    wheels[1].rotation.z = -s.frontSpin
    slider.position.set(-0.16 * s.front, s.front, 0)
    swing.rotation.z = -Math.asin(clamp(s.rear / 0.48, -0.4, 0.4))
    let low = rearLink
        .clone()
        .applyQuaternion(swing.quaternion)
        .add(swing.position),
      seat = V(-0.105, 0.665, 0)
    align(shock, low, seat)
    align(sleeve, seat, mix(seat, low, 0.57))
    for (let { side, upper, lower } of forkBars) {
      let axle = slider.position.clone().add(V(0, 0, side * 0.05)),
        top = V(-0.065, 0.375, side * 0.028)
      align(upper, axle, top)
      align(
        lower,
        axle,
        axle.clone().addScaledVector(top.clone().sub(axle).normalize(), 0.223),
      )
    }
    for (let { side, pieces } of cables) {
      let start = V(0.07, 0.65, side * 0.224)
        .applyQuaternion(fork.quaternion)
        .add(fork.position)
      let path = new T.CubicBezierCurve3(
        start,
        V(0.756 + s.cable, 0.84, side * 0.19),
        V(0.54, 0.77 + s.cable, side * 0.044),
        V(0.25, 0.527, side * 0.042),
      )
      let p = start
      pieces.forEach((m, i) => {
        let b = path.getPoint((i + 1) / pieces.length)
        align(m, p, b)
        p = b
      })
    }
  }
}
