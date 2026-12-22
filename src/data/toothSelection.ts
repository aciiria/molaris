import type { DentalArea, DentalRegion, DentalSurface, DentalTooth, FdiToothNumber } from '../types/dental.ts'

export type ToothSelection =
  | { kind: 'none' }
  | { kind: 'focused'; tooth: FdiToothNumber }
  | { kind: 'region'; tooth: FdiToothNumber; region: DentalRegion }
  | { kind: 'tooth'; tooth: FdiToothNumber }
  | { kind: 'surfaces'; tooth: FdiToothNumber; surfaces: readonly [DentalSurface, ...DentalSurface[]] }

export const noSelection: ToothSelection = { kind: 'none' }

export function selectTooth(tooth: FdiToothNumber): ToothSelection {
  return { kind: 'tooth', tooth }
}

export function toggleSurface(selection: ToothSelection, tooth: DentalTooth, surface: DentalArea): ToothSelection {
  if (surface === 'root' || surface === 'cervical') {
    return selection.kind === 'region' && selection.tooth === tooth.number && selection.region === surface
      ? { kind: 'focused', tooth: tooth.number }
      : { kind: 'region', tooth: tooth.number, region: surface }
  }
  if (!tooth.surfaces.includes(surface)) return selection
  if (selection.kind !== 'surfaces' || selection.tooth !== tooth.number) {
    return { kind: 'surfaces', tooth: tooth.number, surfaces: [surface] }
  }
  const [first, ...rest] = selection.surfaces.includes(surface)
    ? selection.surfaces.filter((item) => item !== surface)
    : [...selection.surfaces, surface]
  return first
    ? { kind: 'surfaces', tooth: tooth.number, surfaces: [first, ...rest] }
    : { kind: 'focused', tooth: tooth.number }
}
