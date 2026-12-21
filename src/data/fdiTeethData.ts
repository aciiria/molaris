import type {
  DentalTooth,
  FdiToothNumber,
  ToothPosition,
  ToothQuadrant,
  ToothType,
} from '../types/dental'

const toothPositions: ReadonlyArray<{
  position: ToothPosition
  label: string
  type: ToothType
}> = [
  { position: 1, label: 'central incisor', type: 'incisor' },
  { position: 2, label: 'lateral incisor', type: 'incisor' },
  { position: 3, label: 'canine', type: 'canine' },
  { position: 4, label: 'first premolar', type: 'premolar' },
  { position: 5, label: 'second premolar', type: 'premolar' },
  { position: 6, label: 'first molar', type: 'molar' },
  { position: 7, label: 'second molar', type: 'molar' },
  { position: 8, label: 'third molar', type: 'molar' },
]

const quadrants: ReadonlyArray<{
  quadrant: ToothQuadrant
  arch: DentalTooth['arch']
  side: DentalTooth['side']
  adjective: string
}> = [
  { quadrant: 1, arch: 'upper', side: 'right', adjective: 'maxillary right' },
  { quadrant: 2, arch: 'upper', side: 'left', adjective: 'maxillary left' },
  { quadrant: 3, arch: 'lower', side: 'left', adjective: 'mandibular left' },
  { quadrant: 4, arch: 'lower', side: 'right', adjective: 'mandibular right' },
]

export const fdiTeeth: DentalTooth[] = quadrants.flatMap(
  ({ quadrant, arch, side, adjective }) =>
    toothPositions.map(({ position, label, type }) => ({
      number: `${quadrant}${position}` as FdiToothNumber,
      name: `${adjective} ${label}`,
      type,
      quadrant,
      position,
      arch,
      side,
    })),
)

export const getToothByNumber = (
  number: FdiToothNumber,
): DentalTooth | undefined => fdiTeeth.find((tooth) => tooth.number === number)
