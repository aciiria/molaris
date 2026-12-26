import { seatFillings } from './composite.mjs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { bindCore } from './vendor/core.mjs'
import { translateChart } from './chart.mjs'

const base = '/clinical/'

async function readPatch(url) {
  const response = await fetch(base + url)
  if (!response.ok) throw Error('Patch unavailable: ' + url)
  // These are gzip files served as binary. Some static hosts may already
  // have decoded the response. Only inflate bodies with a gzip signature.
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 31 || bytes[1] !== 139) return JSON.parse(new TextDecoder().decode(bytes))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

export function createChartRenderer(model, plan, sources) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const patches = new Map()
  const templates = new Set()
  let released = false
  const load = async (path) => {
    const scene = sources ? await sources.load(path) : (await loader.loadAsync(base + path)).scene
    if (released) {
      disposeTemplate(scene)
      throw Error('Viewer closed')
    }
    templates.add(scene)
    return scene
  }
  function read(path) {
    if (!patches.has(path)) {
      const request = sources ? sources.read(path) : readPatch(path)
      patches.set(path, request.catch((error) => {
        patches.delete(path)
        throw error
      }))
    }
    return patches.get(path)
  }
  const core = bindCore(model, plan, load, read)
  const { records } = core
  const gums = ['Upper_Gingiva','Lower_Gingiva'].map((name) => model.getObjectByName(name))
  const signatures = new Map()
  const pending = new Map()
  let generation = 0
  let inspection
  let moving = false
  const internalGeometry = new Set()

  function inspect(view) {
    inspection = view
    const fade = new Set()
    for (const [id, record] of records) {
      const active = view.selected.has(String(id))
      const node = record.node
      const internal = record.group?.children.some((child) => child.userData.internal)
      const reveal = internal && active
      node.visible = !record.absent && !view.hidden.has(String(id))
      if (!node.visible) continue
      if (reveal || record.mode !== 'erupted' || record.exposeRoot) fade.add(record.d.arch)
      node.traverse((part) => {
        if (!part.isMesh) return
        if (part.userData.internal) {
          // The infection owns its translucent material, including depthWrite.
          if (part.name.startsWith('Apical_')) {
            internalGeometry.add(part.geometry)
            Object.assign(part.material.userData, {
              archBaseOpacity: part.material.userData.archBaseOpacity ?? part.material.opacity, archBaseTransparent: true, archBaseDepthWrite: false,
            })
          } else view.opacity(part.material, 1)
          return
        }
        part.userData.inspectableShell = Boolean(reveal)
        if (part.userData.surfaceMaterial) view.decorate?.(part, node, String(id))
        view.opacity(part.material, reveal ? 0.12 : 1)
      })
    }
    for (const gum of gums) {
      view.opacity(gum.material, view.xray || fade.has(gum.name.split('_')[0].toLowerCase()) ? 0.14 : 1)
    }
  }

  async function reconcile(findings) {
    if (released) return
    const revision = ++generation
    const { sites, issues } = translateChart(findings, plan)
    const jobs = []
    // Clear removals and changed poses first, so a removed neighbour cannot
    // prevent an otherwise valid pose on the next snapshot.
    for (const [id, record] of records) {
      const entries = sites.get(id) ?? []
      const key = JSON.stringify(entries)
      const request = pending.get(id)
      if (request?.key === key || (!request && (signatures.get(id) ?? '[]') === key)) continue
      if (!entries.length || record.mode !== 'erupted') {
        void core.set(id, [])
        signatures.delete(id)
        pending.delete(id)
        record.absent = record.exposeRoot = false
      }
      if (entries.length) jobs.push({ id, key, entries, record })
    }
    for (const { id, key, entries, record } of jobs) {
      const job = { key }
      pending.set(id, job)
      job.result = core.set(id, entries).then((applied) => {
        if (!applied || released || pending.get(id) !== job) return
        seatFillings(record)
        signatures.set(id, key)
        record.absent = entries.some((entry) => plan.findings[entry.finding].code === 'missing')
        record.exposeRoot = entries.some((entry) =>
          entry.surfaces?.includes('root') || ['retained', 'cervical'].includes(plan.findings[entry.finding].code))
      }).catch((error) => {
        if (released || pending.get(id) !== job) return
        void core.set(id, [])
        signatures.delete(id)
        record.absent = record.exposeRoot = false
        return 'FDI ' + id + ' · ' + error.message
      }).finally(() => {
        if (pending.get(id) === job) pending.delete(id)
      })
    }
    if (inspection) inspect(inspection)
    const failures = await Promise.all([...pending.values()].map((job) => job.result))
    if (released || revision !== generation) return
    moving = [...records.values()].some((record) => record.motion)
    if (inspection) inspect(inspection)
    return [...issues, ...failures.filter(Boolean)]
  }

  function tick(seconds) {
    if (moving) core.tick(seconds)
    return moving
  }

  function disposeTemplate(group) {
    group.traverse((node) => {
      if (!node.isMesh) return
      node.geometry.dispose()
      for (const material of [node.material].flat()) material.dispose()
    })
  }
  function dispose() {
    released = true
    ++generation
    for (const [id, record] of records) {
      if (record.group || pending.has(id)) void core.set(id, [])
      record.base.forEach((part) => part.material.dispose())
    }
    internalGeometry.forEach((geometry) => geometry.dispose())
    templates.forEach(disposeTemplate)
    templates.clear()
    patches.clear()
  }
  return { reconcile, tick, inspect, dispose, records }
}
