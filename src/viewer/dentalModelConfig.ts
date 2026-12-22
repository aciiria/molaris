type Vector3 = readonly [number, number, number]

export interface DentalModelConfig {
  version: 1
  format: 'legacy-scan' | 'direct-fdi'
  url: string
  contract?: 'molaris-v7'
  standardUrl?: string
  /** Scene scale before grouping, in viewer units per exported unit. */
  scale: number
  /** Hinge location in viewer units after scaling. */
  jawPivot: Vector3
}

export const legacyDentalModel: DentalModelConfig = {
  version: 1,
  format: 'legacy-scan',
  url: '/dental-arch.glb',
  scale: 1,
  jawPivot: [0, 0, 0.55],
}

export const activeDentalModel: DentalModelConfig = {
  version: 1,
  format: 'direct-fdi',
  contract: 'molaris-v7',
  url: '/dental/v7/molaris.glb',
  standardUrl: '/dental/v7/molaris-v06.glb',
  scale: 1,
  jawPivot: [0, 0.11, 0.53],
}

export const dentalCamera = {
  position: [0, 0.35, -2.85] as const,
  target: [0, 0.065, 0.07] as const,
  fov: 35,
}
