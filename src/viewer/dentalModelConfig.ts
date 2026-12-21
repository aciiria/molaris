type Vector3 = readonly [number, number, number]

export interface DentalModelConfig {
  version: 1
  format: 'legacy-scan' | 'direct-fdi'
  url: string
  /** Scene scale before grouping, in viewer units per exported unit. */
  scale: number
  /** Hinge location in viewer units after scaling. */
  jawPivot: Vector3
}

export const activeDentalModel: DentalModelConfig = {
  version: 1,
  format: 'legacy-scan',
  url: '/dental-arch.glb',
  scale: 1,
  jawPivot: [0, 0, 0.55],
}
