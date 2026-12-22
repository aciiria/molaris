import { Mesh } from 'three'
import type { Intersection, Object3D } from 'three'
import { getSurfaceCode } from '../data/dentalSurfaces.ts'
import type { DentalTooth } from '../types/dental.ts'
import { resolveHit } from './molaris-v7/molaris.mjs'
import type { SurfaceHit } from './molaris-v7/molaris.mjs'

export function isVisible(object: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false
  }
  return true
}

export function pickPhase7Surface(intersections: readonly Intersection[]) {
  // Match the supplied adapter's opaque occlusion and translucent click-through.
  const firstOpaque = intersections.find(({ object, face }) => {
    if (!(object instanceof Mesh) || !isVisible(object)) return false
    const material = Array.isArray(object.material)
      ? object.material[face?.materialIndex ?? 0]
      : object.material
    return material?.visible && (!material.transparent || material.opacity >= 1)
  })
  return resolveHit(firstOpaque)
}

export function getChartSurfaceForHit(tooth: DentalTooth, hit: SurfaceHit) {
  if (hit.region === 'cervical' || hit.region === 'root') return hit.region
  const label = hit.region[0].toUpperCase() + hit.region.slice(1)
  return getSurfaceCode(tooth, label)
}

export function getRootSurfaceForHit(tooth: DentalTooth, hit: SurfaceHit) {
  if (hit.region !== 'root') return undefined
  const code = getSurfaceCode(tooth, hit.side[0].toUpperCase() + hit.side.slice(1))
  return code === 'M' || code === 'D' || code === 'B' || code === 'L' ? code : undefined
}
