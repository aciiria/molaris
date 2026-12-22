import { Color, Matrix4, MeshStandardMaterial, Vector2, Vector3 } from 'three'
import type { Material, Mesh, Object3D } from 'three'
import type { DentalArea } from '../types/dental.ts'
import { frameFor } from './molaris-v7/molaris.mjs'

const areaIndices: Record<DentalArea, number> = {
  M: 0, D: 1, B: 2, L: 3, I: 4, O: 4, cervical: 5, root: 6,
}

export function getAnatomicalTintMask(areas: readonly DentalArea[]) {
  const mask = new Float32Array(7)
  for (const area of areas) mask[areaIndices[area]] = 1
  return mask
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
    uMolarisRoot: { value: /_Cementum$/i.test(material.name) },
    uMolarisIncisal: { value: frame.edge === 'incisal' },
    uMolarisActive: { value: false },
    uMolarisSelection: { value: getAnatomicalTintMask([]) },
    uMolarisRegionFindings: { value: new Vector2() },
    uMolarisCervicalColor: { value: new Color() },
    uMolarisRootColor: { value: new Color() },
    uMolarisTint: { value: new Color('#38BDF8').multiplyScalar(0.45) },
  }

  material.customProgramCacheKey = () => `molaris-anatomy-${frame.cej.length}`
  material.onBeforeCompile = (shader) => {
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
        uniform vec2 uMolarisCenter, uMolarisRadius, uMolarisRegionFindings;
        uniform float uMolarisCej[MOLARIS_CEJ_SIZE], uMolarisHeight, uMolarisSelection[7];
        uniform bool uMolarisRoot, uMolarisIncisal, uMolarisActive;
        uniform vec3 uMolarisTint, uMolarisRootColor, uMolarisCervicalColor;
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (uMolarisActive) {
          ${regionShader}
          if (region == 5) diffuseColor.rgb = mix(diffuseColor.rgb, uMolarisCervicalColor, uMolarisRegionFindings.x);
          if (region == 6) diffuseColor.rgb = mix(diffuseColor.rgb, uMolarisRootColor, uMolarisRegionFindings.y);
          totalEmissiveRadiance += uMolarisTint * uMolarisSelection[region];
        }
      `)
  }

  return {
    update(areas: readonly DentalArea[], cervicalColor: string | undefined, rootColor: string | undefined) {
      uniforms.uMolarisActive.value = areas.length > 0 || !!cervicalColor || !!rootColor
      uniforms.uMolarisSelection.value.set(getAnatomicalTintMask(areas))
      uniforms.uMolarisRegionFindings.value.set(cervicalColor ? 0.7 : 0, rootColor ? 0.7 : 0)
      if (cervicalColor) uniforms.uMolarisCervicalColor.value.set(cervicalColor)
      if (rootColor) uniforms.uMolarisRootColor.value.set(rootColor)
    },
  }
}
