import { Color, Mesh, MeshStandardMaterial } from 'three'
import type { Material, Object3D } from 'three'

export function cloneAuthoredMaterials(arch: Object3D) {
  const bindings: { mesh: Mesh; material: Material; source: Material }[] = []
  arch.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const clone = (source: Material) => {
      const material = source.clone()
      bindings.push({ mesh: node, material, source })
      return material
    }
    node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material)
  })
  return bindings
}

export function applyAuthoredToothAppearance(
  material: Material,
  source: Material,
  conditionColor: string | undefined,
  interaction: 'normal' | 'hovered' | 'selected',
) {
  if (!(material instanceof MeshStandardMaterial) || !(source instanceof MeshStandardMaterial)) return
  material.color.copy(source.color)
  if (conditionColor) material.color.lerp(new Color(conditionColor), 0.7)
  material.emissive.copy(source.emissive)
  material.emissiveIntensity = source.emissiveIntensity
  if (interaction !== 'normal') {
    material.emissive.set(interaction === 'selected' ? '#0F766E' : '#38BDF8')
    material.emissiveIntensity = interaction === 'selected' ? 0.42 : 0.22
  }
}
