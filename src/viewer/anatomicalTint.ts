import { Color, Matrix4, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { Material, Mesh, Object3D } from 'three'
import { getChartCondition } from '../data/chartConditions.ts'
import { getLocalizedVisualCondition } from '../data/findingRules.ts'
import type { ChartFinding, DentalArea, DentalTooth, RootSurface } from '../types/dental.ts'
import { frameFor } from './molaris-v7/molaris.mjs'

const areaIndices: Record<DentalArea, number> = {
  M: 0, D: 1, B: 2, L: 3, I: 4, O: 4, cervical: 5, root: 6,
}

export function getAnatomicalTintMask(areas: readonly DentalArea[]) {
  const mask = new Float32Array(7)
  for (const area of areas) mask[areaIndices[area]] = 1
  return mask
}

export function getAnatomicalFindingColors(tooth: DentalTooth, findings: readonly ChartFinding[]) {
  const colors: (string | undefined)[] = Array(7).fill(undefined)
  if (findings.length === 0) return colors
  const areas: readonly DentalArea[] = [...tooth.surfaces, 'cervical', 'root']
  for (const area of areas) {
    const condition = getLocalizedVisualCondition(area === 'root' ? findings.filter((finding) => !finding.rootSurface) : findings, area)
    if (condition) colors[areaIndices[area]] = getChartCondition(condition)?.color
  }
  return colors
}

export function getAnatomicalRootSurfaceColors(findings: readonly ChartFinding[]) {
  return (['M', 'D', 'B', 'L'] as const).map((side) => {
    const condition = getLocalizedVisualCondition(findings.filter((finding) => finding.rootSurface === side), 'root')
    return condition ? getChartCondition(condition)?.color : undefined
  })
}

// Fragment positions are in the same tooth-node local space as resolveHit.
// This mirrors the decisions in molaris-v7/surface.mjs, including CEJ sampling.
const regionShader = `
  vec3 p = vMolarisLocal - uMolarisOrigin;
  float m = dot(uMolarisMesial, p);
  float b = dot(uMolarisFacial, p);
  float c = dot(uMolarisCoronal, p);
  vec2 uv = (vec2(m, b) - uMolarisCenter) / uMolarisRadius;
  vec2 polar = vec2(m, b) / uMolarisRadius;
  float angle = polar.x == 0.0 && polar.y == 0.0 ? 0.0 : atan(polar.y, polar.x);
  float t = (1.0 + angle / 6.28318530718) * float(MOLARIS_CEJ_SIZE);
  int i = int(floor(t)) % MOLARIS_CEJ_SIZE;
  float line = mix(uMolarisCej[i], uMolarisCej[(i + 1) % MOLARIS_CEJ_SIZE], fract(t));
  float level = (c - line) / max(0.35 * uMolarisHeight, uMolarisHeight - line);
  int side = abs(uv.x) >= abs(uv.y) ? (uv.x >= 0.0 ? 0 : 1) : (uv.y >= 0.0 ? 2 : 3);
  float cusp = min(1.0, pow(max(abs(uv.x), abs(uv.y)), 2.0));
  float edge = uMolarisIncisal ? 0.84 : 0.56 + 0.26 * cusp;
  int region = uMolarisRoot ? 6 : (level < 0.18 ? 5 : (c / uMolarisHeight >= edge ? 4 : side));
`

export function attachAnatomicalTint(mesh: Mesh, material: Material, root: Object3D) {
  if (!(material instanceof MeshStandardMaterial)) return undefined
  const frame = frameFor(root)
  mesh.updateWorldMatrix(true, false)
  const localFromMesh = new Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld)
  const uniforms = {
    uMolarisMeshToTooth: { value: localFromMesh },
    uMolarisOrigin: { value: new Vector3(...frame.origin) },
    uMolarisMesial: { value: new Vector3(...frame.mesial) },
    uMolarisFacial: { value: new Vector3(...frame.facial) },
    uMolarisCoronal: { value: new Vector3(...frame.coronal) },
    uMolarisCenter: { value: new Vector2(...frame.center) },
    uMolarisRadius: { value: new Vector2(...frame.radius) },
    uMolarisCej: { value: frame.cej },
    uMolarisHeight: { value: frame.height },
    uMolarisRoot: { value: /_Cementum$/i.test(mesh.userData.surfaceMaterial ?? material.name) },
    uMolarisIncisal: { value: frame.edge === 'incisal' },
    uMolarisActive: { value: false },
    uMolarisSelection: { value: getAnatomicalTintMask([]) },
    uMolarisRootSurface: { value: -1 },
    uMolarisRootSurfaceColors: { value: Array.from({ length: 4 }, () => new Vector4()) },
    uMolarisFindingColors: { value: Array.from({ length: 7 }, () => new Vector4()) },
    uMolarisTint: { value: new Color('#38BDF8').multiplyScalar(0.45) },
  }

  const previousCompile = material.onBeforeCompile.bind(material)
  const previousKey = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${previousKey}-molaris-anatomy-${frame.cej.length}`
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform mat4 uMolarisMeshToTooth;
        varying vec3 vMolarisLocal;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vMolarisLocal = (uMolarisMeshToTooth * vec4(transformed, 1.0)).xyz;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        #define MOLARIS_CEJ_SIZE ${frame.cej.length}
        varying vec3 vMolarisLocal;
        uniform vec3 uMolarisOrigin, uMolarisMesial, uMolarisFacial, uMolarisCoronal;
        uniform vec2 uMolarisCenter, uMolarisRadius;
        uniform float uMolarisCej[MOLARIS_CEJ_SIZE], uMolarisHeight, uMolarisSelection[7];
        uniform bool uMolarisRoot, uMolarisIncisal, uMolarisActive;
        uniform vec3 uMolarisTint;
        uniform vec4 uMolarisFindingColors[7], uMolarisRootSurfaceColors[4];
        uniform int uMolarisRootSurface;
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (uMolarisActive) {
          ${regionShader}
          vec4 finding = uMolarisFindingColors[region];
          diffuseColor.rgb = mix(diffuseColor.rgb, finding.rgb, finding.a);
          if (region == 6) {
            vec4 rootFinding = uMolarisRootSurfaceColors[side];
            diffuseColor.rgb = mix(diffuseColor.rgb, rootFinding.rgb, rootFinding.a);
          }
          float selection = (region == 6 || region == 5) && uMolarisRootSurface >= 0
            ? (side == uMolarisRootSurface ? uMolarisSelection[region] : 0.0) : uMolarisSelection[region];
          totalEmissiveRadiance += uMolarisTint * selection;
        }
      `)
  }

  return {
    update(areas: readonly DentalArea[], findingColors: readonly (string | undefined)[],
      rootColors: readonly (string | undefined)[], selectedRootSurface?: RootSurface) {
      uniforms.uMolarisActive.value = areas.length > 0 || findingColors.some(Boolean) || rootColors.some(Boolean)
      uniforms.uMolarisSelection.value.set(getAnatomicalTintMask(areas))
      uniforms.uMolarisRootSurface.value = selectedRootSurface ? areaIndices[selectedRootSurface] : -1
      const color = new Color()
      const applyColor = (colors: readonly (string | undefined)[]) => (uniform: Vector4, index: number) => {
        const hex = colors[index]
        if (!hex) {
          uniform.set(0, 0, 0, 0)
          return
        }
        color.set(hex)
        uniform.set(color.r, color.g, color.b, 0.7)
      }
      uniforms.uMolarisFindingColors.value.forEach(applyColor(findingColors))
      uniforms.uMolarisRootSurfaceColors.value.forEach(applyColor(rootColors))
    },
  }
}
