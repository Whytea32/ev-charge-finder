// The rendering model restores optional unknown fields. Keep the bundled source
// snapshot small without filling gaps or changing identity/provenance.
export function compactSnapshot(value) {
  if (Array.isArray(value)) return value.map(compactSnapshot)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    if (item === null || item === '') return []
    const compact = compactSnapshot(item)
    if (typeof compact === 'object' && Object.keys(compact).length === 0) return []
    return [[key, compact]]
  }))
  return value
}
