import type { Mesh, Object3D, Material } from 'three'
import type { ChartFinding, FdiToothNumber } from '../../types/dental.ts'

interface Inspection {
  hidden: ReadonlySet<string>
  selected: ReadonlySet<string>
  xray: boolean
  decorate(mesh: Mesh, root: Object3D, id: FdiToothNumber): void
  opacity(material: Material, alpha: number): void
}

export function createChartRenderer(model: Object3D, plan: object): {
  reconcile(findings: readonly ChartFinding[]): Promise<string[] | undefined>
  inspect(view: Inspection): void
  tick(seconds: number): boolean
  dispose(): void
}
