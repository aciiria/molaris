import type { DentalSurface, DentalTooth, FdiToothNumber } from '../types/dental.ts'

export type ToothSelection =
  | { kind: 'none' }
  | { kind: 'tooth'; tooth: FdiToothNumber }
  | { kind: 'surfaces'; tooth: FdiToothNumber; surfaces: readonly [DentalSurface, ...DentalSurface[]] }

export const noSelection: ToothSelection = { kind: 'none' }

export function selectTooth(tooth: FdiToothNumber): ToothSelection {
  return { kind: 'tooth', tooth }
}

export function toggleSurface(selection: ToothSelection, tooth: DentalTooth, surface: DentalSurface): ToothSelection {
  if (!tooth.surfaces.includes(surface)) return selection
  if (selection.kind !== 'surfaces' || selection.tooth !== tooth.number) {
    return { kind: 'surfaces', tooth: tooth.number, surfaces: [surface] }
  }
  const [first, ...rest] = selection.surfaces.includes(surface)
    ? selection.surfaces.filter((item) => item !== surface)
    : [...selection.surfaces, surface]
  return first
    ? { kind: 'surfaces', tooth: tooth.number, surfaces: [first, ...rest] }
    : selectTooth(tooth.number)
}
