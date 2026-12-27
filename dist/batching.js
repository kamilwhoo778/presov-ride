// Vertex spacing is concentrated around the tyre path and test features.
function groundStrip(width, offset) {
  const axis = [],
    cross = offset
      ? [4, 4.2, 4.8, 5.7, 6.6, 8, 24, 136]
      : [-4, -3.8, -2, -1, 0, 0.25, 0.5, 1.5, 2.5, 3.8, 4]
  for (let i = -2000; i <= 2000; i++) {
    let t = ((((i + 800) % 1600) + 1600) % 1600) - 800
    if (
      i % 4 === 0 ||
      Math.abs(t - 150) < 10 ||
      Math.abs(t - 190) < 10 ||
      Math.abs(t - 430) < 25
    )
      axis.push(i * 0.1)
  }
  let verts = [],
    uv = [],
    ids = [],
    geo = new T.BufferGeometry()
  for (let j = 0; j < cross.length; j++)
    for (let i = 0; i < axis.length; i++) {
      let a = axis[i],
        b = cross[j],
        k = j * axis.length + i
      verts.push(a, -b, roadHeight(a, b))
      uv.push(a / 400 + 0.5, 0.5 - b / width)
      if (i && j)
        ids.push(
          k - axis.length - 1,
          k - 1,
          k,
          k - axis.length - 1,
          k,
          k - axis.length,
        )
    }
  geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(ids)
  geo.computeVertexNormals()
  return geo
}
function batchStatic() {
  const groups = [
    ...wheels,
    crank,
    swing,
    helmetGroup(),
    ...sides.flatMap((o) => [o.shoe, o.boot, ...o.rollers]),
  ]
  function helmetGroup() {
    return head.children.find((o) => o.isGroup)
  }
  for (let p of groups) {
    if (!p) continue
    let all = new Map()
    for (let o of p.children)
      if (o.isMesh && o.visible) {
        let bucket = all.get(o.material) || []
        bucket.push(o)
        all.set(o.material, bucket)
      }
    for (let [m, meshes] of all) {
      if (meshes.length < 2) continue
      let position = [],
        normal = [],
        uv = [],
        indices = []
      for (let o of meshes) {
        o.updateMatrix()
        let g = o.geometry.clone().applyMatrix4(o.matrix),
          base = position.length / 3
        for (let k of g.index.array) indices.push(k + base)
        position.push(...g.attributes.position.array)
        normal.push(...g.attributes.normal.array)
        uv.push(...g.attributes.uv.array)
        p.remove(o)
        g.dispose()
      }
      let geo = new T.BufferGeometry()
      geo.setAttribute("position", new T.Float32BufferAttribute(position, 3))
      geo.setAttribute("normal", new T.Float32BufferAttribute(normal, 3))
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
      geo.setIndex(indices)
      mesh(p, geo, m)
    }
  }
  // Consolidate repeated roadside marker geometry by material.
  const markers = scene.children.filter(
    (g) => g.isGroup && Math.abs(g.position.z) === 7.25,
  )
  for (let i = 0; i < 3; i++) {
    let batch = new T.InstancedMesh(
      cube,
      markers[0].children[i].material,
      markers.length,
    )
    markers.forEach((g, k) => {
      g.updateMatrixWorld()
      batch.setMatrixAt(k, g.children[i].matrixWorld)
    })
    batch.computeBoundingSphere()
    scene.add(batch)
    cleaners.push(() => batch.dispose())
  }
  for (let g of markers) scene.remove(g)
}
