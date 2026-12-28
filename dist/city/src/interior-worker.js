// Bake window lighting and shop geometry away from the render thread.
// Only packed buffers cross the thread boundary, never the scene graph.
import * as church from "./church.js"
import * as novum from "./novum.js"

self.onmessage = ({ data: { windows, tenants, uv, lite } }) => {
  const built = windows ? church.build(windows) : novum.build(tenants, uv, lite)
  const buffers = []
  const parts = built.entries().map(({ material, mesh }) => {
    const { count, position, normal, color, uv, index } = mesh
    for (const a of [position, normal, color, uv, index]) buffers.push(a.buffer)
    return { material, mesh: { count, position, normal, color, uv, index } }
  })
  self.postMessage(parts, buffers)
}
