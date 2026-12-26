const terminal = new Set(['implant', 'missing', 'retained-root'])
const positions = new Set(['missing', 'implant', 'retained-root', 'impacted', 'unerupted'])
const shells = new Set(['crown', 'caries', 'non-carious-lesion', 'fracture'])

// Snapshot projection only. Status on an existing observation may describe
// its linked treatment. It never changes the original clinical observation.
export function projectChart(entries, mode) {
  if (mode === 'healthy') return []
  const current = entries.filter((item) => !item.supersededBy && item.recordKind !== 'planned')
  if (mode === 'current') return current
  const plans = entries.filter((item) =>
    item.recordKind === 'planned' && item.status !== 'deferred' && !item.supersededBy)
  const actions = plans.map((item) => ({ ...item, recordKind: 'existing' }))
  const remaining = current.filter((item) => {
    const atSite = actions.filter((change) => change.tooth === item.tooth)
    if (!atSite.length) return true
    if (atSite.some(({ condition }) => terminal.has(condition))) {
      return false
    }
    if (atSite.some(({ condition }) => condition === 'crown')) {
      return !shells.has(item.condition) && (!positions.has(item.condition))
    }
    if (atSite.some(({ condition }) => condition === 'root-canal-treated')) return item.condition !== 'root-canal-treated'
    return true
  })
  // A proposed restoration covers decay or an earlier filling only where
  // their charted surfaces coincide. Keep the original chart entries intact.
  const visible = remaining.flatMap(item => {
    if (!['caries', 'filling'].includes(item.condition)) return [item]
    const fillings = actions.filter(change => change.condition === 'filling' &&
      change.tooth === item.tooth && change.region === item.region &&
      change.rootSurface === item.rootSurface)
    if (!fillings.length) return [item]
    if (item.region) return []
    const covered = new Set(fillings.flatMap(change => change.surfaces))
    const surfaces = item.surfaces.filter(surface => !covered.has(surface))
    if (surfaces.length === item.surfaces.length) return [item]
    return surfaces.length ? [{ ...item, surfaces }] : []
  })
  return [...visible, ...actions]
}
