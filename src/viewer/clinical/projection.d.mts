import type { ChartFinding } from '../../types/dental.ts'
export function projectChart(entries: readonly ChartFinding[], mode: 'current' | 'proposed' | 'healthy'): ChartFinding[]
