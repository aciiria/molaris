// Chart IDs, never display labels or Universal numbers, drive the manifest.
const codes = {
  caries: 'caries', 'non-carious-lesion': 'cervical', missing: 'missing',
  fracture: 'fracture', impacted: 'impacted', implant: 'implant', crown: 'crown',
  'root-canal-treated': 'rct', 'apical-infection': 'apical',
  'retained-root': 'retained', unerupted: 'unerupted',
}
function codeFor(entry) {
  if (entry.condition === 'mobility') return 'grade' + entry.mobilityGrade
  if (entry.condition === 'filling') return entry.material === 'amalgam' || entry.material === 'composite' ? entry.material : undefined
  return Object.hasOwn(codes, entry.condition) ? codes[entry.condition] : undefined
}

function locations(entry, site, code) {
  const { face, oral, edge } = site.frame
  const names = { B: face, L: oral, M: 'mesial', D: 'distal', I: 'incisal', O: 'occlusal' }
  if (entry.region === 'root') {
    return [!entry.rootSurface || entry.rootSurface === 'B' ? 'root' : 'root ' + entry.rootSurface]
  }
  if (entry.region === 'cervical') {
    const side = names[entry.rootSurface ?? 'B']
    return [code === 'cervical' ? side : 'cervical']
  }
  if (entry.surfaces?.length) return entry.surfaces.map((key) => names[key] ?? key)
  return [code === 'cervical' ? face : edge]
}

export function translateChart(entries, plan) {
  const rules = new Map(Object.entries(plan.findings).map(([finding, rule]) => [rule.code, { ...rule, finding }]))
  const sites = new Map()
  const notices = new Set()
  for (const entry of entries) {
    if (entry.supersededBy || entry.recordKind === 'planned') continue
    const id = Number(entry.tooth)
    const site = plan.sites['Tooth_' + id]
    const code = codeFor(entry)
    const rule = rules.get(code)
    const warn = (message) => notices.add('FDI ' + entry.tooth + ' · ' + message)
    if (!site || site.fdi !== id || String(id) !== String(entry.tooth) || !rule?.supportedFDI.includes(id)) {
      warn((rule?.finding ?? entry.material ?? entry.condition) + ' unavailable in 3D.')
      continue
    }
    const result = { finding: rule.finding }
    if (rule.scope === 'surface') {
      const supported = new Set()
      for (const surface of locations(entry, site, code)) {
        if (site.surfaces[code].includes(surface)) supported.add(surface)
        else warn(rule.finding + ' · ' + surface + ' unavailable in 3D.')
      }
      if (!supported.size) continue
      result.surfaces = [...supported].sort()
    }
    if (code === 'apical' && entry.root) {
      if (!Object.hasOwn(site.apices, entry.root)) {
        warn('Unsupported apex ' + entry.root)
        continue
      }
      result.root = entry.root
    }
    if (code === 'impacted' && entry.wisdomImpaction && entry.wisdomImpaction !== rule.pose) {
      warn('Unsupported impaction angle ' + entry.wisdomImpaction)
      continue
    }
    const group = sites.get(id) ?? []
    const same = group.find((item) => item.finding === result.finding && item.root === result.root)
    if (same?.surfaces) same.surfaces = [...new Set([...same.surfaces, ...result.surfaces])].sort()
    if (!same) group.push(result)
    sites.set(id, group)
  }
  // The runtime joins a distal pair as OD, but the shipped manifest names
  // that connected mask DO. Normalize after merging across chart entries.
  for (const [id, group] of sites) {
    for (const item of group) {
      const keys = new Set(item.surfaces)
      if (!keys.has('occlusal') || !keys.has('distal') || keys.has('mesial')) continue
      const { code } = plan.findings[item.finding]
      if (!plan.sites['Tooth_' + id].surfaces[code].includes('DO')) continue
      keys.delete('distal')
      keys.delete('occlusal')
      item.surfaces = [...keys, 'DO'].sort()
    }
  }

  // Detect conflicts before asynchronous loading, so record order and network
  // timing never decide which of two mutually exclusive poses wins.
  const blocked = new Set()
  for (const [id, group] of sites) {
    group.sort((a,b) => a.finding.localeCompare(b.finding))
    const rules = group.map((entry) => plan.findings[entry.finding])
    if (rules.some((rule, index) => rules.slice(0,index).some((other) => !rule.compatible.includes(other.code)))) {
      blocked.add(id)
      notices.add('FDI ' + id + ' · incompatible findings: ' + group.map((item) => item.finding).join(', '))
    }
    for (const rule of rules) {
      if (!rule.pose) continue
      for (const conflict of plan.sites['Tooth_' + id].states[rule.pose].conflicts) {
        const [neighbor, pose] = conflict.split('_')
        if (!sites.get(+neighbor)?.some((item) => plan.findings[item.finding].pose === pose)) continue
        blocked.add(id)
        blocked.add(+neighbor)
        notices.add('FDI ' + [id,+neighbor].sort().join(' / ') + ' · overlapping eruption positions.')
      }
    }
  }
  for (const id of blocked) sites.delete(id)
  return { sites, issues: [...notices] }
}
