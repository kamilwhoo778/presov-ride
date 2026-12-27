const riderImages = []
function attachSurface(mat, source, index) {
  const tex = new T.CanvasTexture(source)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  mat.map = tex
  mat.color.setHex(0xffffff)
  mat.needsUpdate = true
  mat.userData.surface = index
  const c = document.createElement("canvas")
  const scale = Math.min(
    1,
    (renderer.software ? 1024 : 512) / Math.max(source.width, source.height),
  )
  c.width = Math.max(1, Math.round(source.width * scale))
  c.height = Math.max(1, Math.round(source.height * scale))
  const ctx = c.getContext("2d")
  ctx.drawImage(source, 0, 0, c.width, c.height)
  riderImages[index] = {
    pixels: ctx.getImageData(0, 0, c.width, c.height).data,
    w: c.width,
    h: c.height,
  }
  return tex
}
function riderMaterials(materials) {
  const skinMat = materials[0]
  skinMat.roughness = 0.61
  skinMat.metalness = 0
  const img = new Image()
  img.onload = () => {
    if (closed) return
    const albedo = attachSurface(skinMat, img, 0)
    const pores = new T.Texture(img)
    pores.needsUpdate = true
    skinMat.bumpMap = pores
    skinMat.bumpScale = 0.00034
    skinMat.needsUpdate = true
  }
  img.src = "skin.webp"
  const c = document.createElement("canvas")
  c.width = 1024
  c.height = 1024
  const g = c.getContext("2d")
  g.fillStyle = "#ed4615"
  g.fillRect(0, 0, 1024, 1024)
  g.fillStyle = "#16222e"
  g.fillRect(0, 615, 1024, 409)
  g.fillStyle = "#f8efd9"
  g.fillRect(0, 602, 1024, 7)
  for (let i = 0; i < 1024; i += 5) {
    g.fillStyle = "#301a1122"
    g.fillRect(0, i, 1024, 1)
    g.fillStyle = "#ffffff12"
    g.fillRect(i, 0, 1, 1024)
  }
  for (let i of [118, 397, 627, 906]) {
    g.fillStyle = "#03081355"
    g.fillRect(i, 648, 4, 284)
    g.fillStyle = "#ffffff33"
    g.fillRect(i + 4, 648, 2, 284)
  }
  g.fillStyle = "#0c1520"
  g.fillRect(118, 645, 788, 14)
  g.fillStyle = "#fff4e8"
  g.textAlign = "center"
  g.font = "italic 900 106px Arial"
  g.fillText("PREŠOV", 512, 338)
  g.font = "bold 34px Arial"
  g.fillText("S  L  O  V  A  K  I  A", 512, 395)
  for (let i = -1; i <= 1; i++) {
    g.save()
    g.translate(512 + i * 36, 475)
    g.transform(1, 0, -0.4, 1, 0, 0)
    g.fillRect(-10, -25, 19, 50)
    g.restore()
  }
  const jersey = materials[1]
  attachSurface(jersey, c, 1)
  const weave = fabric(orange)
  jersey.bumpMap = weave.bumpMap
  jersey.bumpScale = 0.00035
  weave.dispose()
}
function riderFace() {
  const gear = group(head)
  opticalRig()
  return gear
}
