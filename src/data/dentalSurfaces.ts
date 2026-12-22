import type { DentalRegion, DentalSurface, DentalTooth } from '../types/dental.ts'

const anatomicalLabels = {
  B: ['Labial', 'Buccal'],
  L: ['Palatal', 'Lingual'],
  M: ['Mesial'],
  D: ['Distal'],
  O: ['Occlusal'],
  I: ['Incisal'],
} as const

export type AnatomicalSurface = (typeof anatomicalLabels)[DentalSurface][number]

export function getDentalSurfaceLabel(tooth: DentalTooth, surface: DentalSurface): AnatomicalSurface {
  if (surface === 'B') return anatomicalLabels.B[tooth.surfaces.includes('I') ? 0 : 1]
  if (surface === 'L') return anatomicalLabels.L[tooth.arch === 'upper' ? 0 : 1]
  return anatomicalLabels[surface][0]
}

export function getSurfaceCode(tooth: DentalTooth, label: string) {
  return tooth.surfaces.find((surface) => getDentalSurfaceLabel(tooth, surface) === label)
}

export function getChartSurfacePositions(tooth: DentalTooth) {
  return {
    top: tooth.arch === 'upper' ? 'B' : 'L',
    right: tooth.side === 'right' ? 'M' : 'D',
    bottom: tooth.arch === 'upper' ? 'L' : 'B',
    left: tooth.side === 'right' ? 'D' : 'M',
    center: tooth.surfaces.includes('I') ? 'I' : 'O',
  } as const
}

export const dentalRegionLabels: Record<DentalRegion, string> = { root: 'Root', cervical: 'Cervical' }
