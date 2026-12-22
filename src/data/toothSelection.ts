import type { DentalArea, DentalRegion, DentalSurface, DentalTooth, FdiToothNumber, RootSurface } from '../types/dental.ts'

export type ToothTarget =
  | { kind: 'focused'; tooth: FdiToothNumber }
  | { kind: 'region'; tooth: FdiToothNumber; region: DentalRegion; rootSurface?: RootSurface }
  | { kind: 'tooth'; tooth: FdiToothNumber }
  | { kind: 'surfaces'; tooth: FdiToothNumber; surfaces: readonly [DentalSurface, ...DentalSurface[]] }

export type ToothSelection = ToothTarget | { kind: 'none' } | {
  kind: 'batch'
  tooth: FdiToothNumber
  targets: readonly ToothTarget[]
}

export function getSelectionTargets(selection: ToothSelection): readonly ToothTarget[] {
  return selection.kind === 'none' ? [] : selection.kind === 'batch' ? selection.targets : [selection]
}

export function getSelectedTarget(selection: ToothSelection, tooth: FdiToothNumber) {
  return getSelectionTargets(selection).find((target) => target.tooth === tooth)
}

export function updateChartSelection(
  current: ToothSelection,
  tooth: DentalTooth,
  area: DentalArea | undefined,
  additive: boolean,
  rootSurface?: RootSurface,
): ToothSelection {
  if (!additive) {
    return area ? toggleSurface(getSelectedTarget(current, tooth.number) ?? noSelection, tooth, area, rootSurface) : selectTooth(tooth.number)
  }
  const previous = getSelectedTarget(current, tooth.number)
  const targets = getSelectionTargets(current).filter((target) => target.tooth !== tooth.number)
  const next = area ? toggleSurface(previous ?? noSelection, tooth, area, rootSurface)
    : previous ? noSelection : selectTooth(tooth.number)
  if (next.kind !== 'none' && next.kind !== 'batch') targets.push(next)
  const active = targets.at(-1)
  if (!active) return noSelection
  return targets.length === 1 ? active : { kind: 'batch', tooth: active.tooth, targets }
}

export const noSelection: ToothSelection = { kind: 'none' }

export function selectTooth(tooth: FdiToothNumber): ToothSelection {
  return { kind: 'tooth', tooth }
}

export function toggleSurface(selection: ToothSelection, tooth: DentalTooth, surface: DentalArea, rootSurface?: RootSurface): ToothSelection {
  if (surface === 'root' || surface === 'cervical') {
    return selection.kind === 'region' && selection.tooth === tooth.number && selection.region === surface && selection.rootSurface === rootSurface
      ? { kind: 'focused', tooth: tooth.number }
      : { kind: 'region', tooth: tooth.number, region: surface, ...(surface === 'root' && rootSurface ? { rootSurface } : {}) }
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
