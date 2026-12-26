import { Float32BufferAttribute } from 'three'

// Keep all intact enamel and restoration faces in one opaque draw. The
// runtime supplies the exact index partitions, including any separate decay.
export function seatFillings(record) {
  const shell = record.group.getObjectByName('SurfaceLoss_' + record.d.fdi)
  if (!shell) return
  const enamel = shell.children[0]
  const fillings = shell.children.filter(part => part.userData.surfaceMaterial === 'Filling_Enamel')
  if (!fillings.length) return

  const indexed = enamel.geometry
  const indices = Array.from(indexed.index.array)
  const ranges = []
  for (const filling of fillings) {
    const start = indices.length
    for (const index of filling.geometry.index.array) indices.push(index)
    ranges.push({ start, end: indices.length, filling })
  }
  indexed.setIndex(indices)
  // A vertex at a restoration margin can have a different finish on either
  // face. Expand the corners without moving any of the healthy positions.
  const geometry = indexed.toNonIndexed()
  const finish = new Float32Array(indices.length * 2)
  const colors = geometry.getAttribute('color')
  for (const { start, end, filling } of ranges) {
    const { color, roughness, metalness } = filling.material
    for (let i = start; i < end; i++) {
      colors.setXYZ(i, color.r, color.g, color.b)
      finish[i * 2] = roughness
      finish[i * 2 + 1] = metalness
    }
    filling.removeFromParent()
    filling.geometry.dispose()
    filling.material.dispose()
  }
  geometry.setAttribute('restorationFinish', new Float32BufferAttribute(finish, 2))
  enamel.geometry = geometry
  indexed.dispose()

  enamel.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 restorationFinish; varying vec2 vRestorationFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestorationFinish = restorationFinish;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRestorationFinish;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vRestorationFinish.x > 0.0) roughnessFactor = vRestorationFinish.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vRestorationFinish.x > 0.0) metalnessFactor = vRestorationFinish.y;')
  }
  enamel.material.customProgramCacheKey = () => 'molaris-seated-fillings-v1'
}
