import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { resolveHit, frameFor } from '../clinical/vendor/surface.mjs'
export { resolveHit, frameFor }

export async function loadMolaris(url, fallbackURL) {
  const loader = new GLTFLoader()
  if (MeshoptDecoder.supported) loader.setMeshoptDecoder(MeshoptDecoder)
  const {scene} = await loader.loadAsync(!MeshoptDecoder.supported && fallbackURL ? fallbackURL : url)
  return bindMolaris(scene)
}

// Bind one uncached instance. Each tooth owns its two separate materials.
export function bindMolaris(scene) {
  const teeth = new Map()
  scene.traverse(node => {
    const {toothId, fdiNumber} = node.userData
    if (!toothId) return
    if (teeth.has(toothId) || toothId !== 'Tooth_'+fdiNumber ||
        !/^[1-4][1-8]$/.test(String(fdiNumber)) || frameFor(node).version !== 1)
      throw Error('Invalid Molaris node '+toothId)
    teeth.set(toothId,node)
  })
  if (teeth.size !== 32) throw Error('Expected 32 permanent tooth nodes')
  const arches = {}, gums = {}
  for (const id of ['Upper','Lower']) {
    arches[id] = scene.getObjectByName(id)
    gums[id] = scene.getObjectByName(id+'_Gingiva')
    if (!arches[id] || !gums[id]) throw Error('Missing arch or gingiva '+id)
  }
  function setGingiva(arch,opacity) {
    if (!Number.isFinite(opacity) || opacity<0 || opacity>1) throw RangeError('Opacity must be 0–1')
    const gum = gums[arch]
    gum.visible = opacity>0
    gum.traverse(part=>{
      if (!part.isMesh) return
      const m = part.material
      if (m.transparent !== (opacity<1)) m.needsUpdate=true
      m.opacity=opacity
      m.transparent=opacity<1
      m.depthWrite=opacity===1
    })
  }
  function pick(raycaster) {
    scene.updateWorldMatrix(true,true)
    const visible=[]
    scene.traverseVisible(o=>{
      if (o.isMesh && o.material.visible && !(o.material.transparent && o.material.opacity<1))
        visible.push(o)
    })
    return resolveHit(raycaster.intersectObjects(visible,false)[0])
  }
  return { scene, teeth, arches, gums, setGingiva, pick }
}
