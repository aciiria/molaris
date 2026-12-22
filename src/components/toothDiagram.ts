import { getChartSurfacePositions } from '../data/dentalSurfaces.ts'
import type { DentalTooth } from '../types/dental'

export function getToothDiagram(tooth: DentalTooth) {
  const positions = getChartSurfacePositions(tooth)
  return [
    { surface: positions.top, path: 'M2 2H46L31 17H17Z' },
    { surface: positions.right, path: 'M46 2V46L31 31V17Z' },
    { surface: positions.bottom, path: 'M2 46H46L31 31H17Z' },
    { surface: positions.left, path: 'M2 2V46L17 31V17Z' },
    { surface: positions.center, path: 'M17 17H31V31H17Z' },
  ]
}

export const toothRegionPath = 'M2 46H46L32 61H16Z'
