// The GLB is built by tools/vintage.py. Both render paths and the ray tracer
// use the same parent-relative pivots and indexed vertices.
function vintageBike(parent) {
  const frame = group(parent),
    fork = group(frame),
    crank = group(frame),
    rear = group(frame),
    front = group(fork),
    left = group(crank),
    right = group(crank),
    sprocket = group(frame),
    housing = group(frame),
    nodes = { frame, fork, crank, rear, front, left, right, sprocket, housing }
  const headAxis = V(-0.34, 0.94, 0).normalize(),
    shaft = V(0, 0, 1)
  let cable, initial
  const stop = new AbortController()
  cleaners.push(() => stop.abort())

  async function load() {
    const response = await fetch("vintage.glb", { signal: stop.signal })
    if (!response.ok) throw Error("Bike download failed")
    const data = await response.arrayBuffer(),
      header = new DataView(data)
    if (
      header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(8, true) !== data.byteLength
    )
      throw Error("Incomplete bike download")
    const size = header.getUint32(12, true),
      glb = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)))
    const view = (k) => {
      const b = glb.bufferViews[k]
      return new Uint8Array(data, 28 + size + b.byteOffset, b.byteLength)
    }
    function attribute(k) {
      const a = glb.accessors[k],
        buf = view(a.bufferView)
      let values =
        a.componentType === 5126
          ? new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
          : new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)
      if (a.normalized) values = Float32Array.from(values, (x) => x / 65535)
      return new T.BufferAttribute(values, values.length / a.count)
    }
    const maps = await Promise.all(
      glb.images.map(async (image, i) => {
        if (renderer.software && i % 2) return null
        const img = new Image(),
          url = URL.createObjectURL(
            new Blob([view(image.bufferView)], { type: image.mimeType }),
          )
        try {
          img.src = url
          await img.decode()
          return img
        } finally {
          URL.revokeObjectURL(url)
        }
      }),
    )
    if (closed) return
    const surfaces = new Map()
    const materials = glb.materials.map(
      ({ name, pbrMetallicRoughness: p, normalTexture: n }) => {
        const mat = new T.MeshPhysicalMaterial({
          name,
          side: T.DoubleSide,
          metalness: p.metallicFactor,
          roughness: p.roughnessFactor,
          clearcoat: name === "Enamel" ? 0.62 : name === "Leather" ? 0.13 : 0,
          clearcoatRoughness: name === "Leather" ? 0.48 : 0.22,
        })
        const k = p.baseColorTexture.index
        if (!surfaces.has(k)) {
          attachSurface(mat, maps[k], 3 + k / 2)
          if (maps[n.index]) {
            mat.normalMap = new T.Texture(maps[n.index])
            mat.normalMap.needsUpdate = true
          }
          surfaces.set(k, mat)
        } else {
          const shared = surfaces.get(k)
          mat.map = shared.map
          mat.normalMap = shared.normalMap
          mat.userData.surface = shared.userData.surface
        }
        mat.normalScale.set(n.scale, -n.scale)
        return mat
      },
    )
    for (const node of glb.nodes) {
      const obj = nodes[node.name]
      obj.name = node.name
      obj.position.fromArray(node.translation)
      for (const prim of glb.meshes[node.mesh].primitives) {
        const g = new T.BufferGeometry(),
          attrs = prim.attributes,
          uv = attribute(attrs.TEXCOORD_0)
        for (let i = 1; i < uv.array.length; i += 2)
          uv.array[i] = 1 - uv.array[i]
        g.setAttribute("position", attribute(attrs.POSITION))
        g.setAttribute("normal", attribute(attrs.NORMAL))
        g.setAttribute("uv", uv)
        g.setIndex(attribute(prim.indices))
        mesh(obj, g, materials[prim.material])
        if (obj === housing) {
          cable = g.attributes.position
          initial = cable.array.slice()
        }
      }
    }
  }
  function grip(s) {
    return V(0.295, 0.985, s > 0 ? 0.252 : -0.25)
      .sub(fork.position)
      .applyQuaternion(fork.quaternion)
      .add(fork.position)
      .add(frame.position)
  }
  function ankle(s, angle) {
    const pedal = s > 0 ? right : left
    pedal.rotation.z = angle - crank.rotation.z
    return V(-0.055, 0.114, 0)
      .applyAxisAngle(shaft, angle)
      .add(pedal.position.clone().applyQuaternion(crank.quaternion))
      .add(crank.position)
      .add(frame.position)
  }
  const point = V(),
    rotated = V()
  function update(s) {
    // Rigid fork and stays. Resolve the two sprung axle heights into one pose.
    const roll = skating ? 0 : s.lean
    const differential = skating
      ? 0
      : Math.atan2(s.front - s.rear, physics.wheelbase)
    root.position.y = s.height + (skating ? 0 : (s.front + s.rear) * 0.5)
    body.rotation.set(roll, 0, s.pitch + differential, "ZXY")
    body.position.y = 0.021 * (1 - cos(roll))
    fork.quaternion.setFromAxisAngle(headAxis, -s.angle)
    rear.rotation.z = -s.rearSpin
    front.rotation.z = -s.frontSpin
    crank.rotation.z = -s.phase
    sprocket.rotation.z = -s.phase * 2.18
    if (!cable || skating) return
    for (let i = 0; i < cable.count; i++) {
      point.fromArray(initial, i * 3)
      const w = T.MathUtils.smoothstep(point.y, 0.72, 0.92)
      rotated
        .copy(point)
        .sub(fork.position)
        .applyQuaternion(fork.quaternion)
        .add(fork.position)
      point.lerp(rotated, w)
      point.x += s.cable * w * (1 - w)
      cable.setXYZ(i, point.x, point.y, point.z)
    }
    cable.needsUpdate = true
  }
  return { nodes, load, update, grip, ankle }
}
