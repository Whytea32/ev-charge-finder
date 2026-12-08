import { createHash } from 'node:crypto'
import { normalizeStation } from '../../src/data/stationModel.js'
import { regionForLocation } from '../../src/data/coverage.js'
import decisions from '../data/bee-review-decisions.json' with { type: 'json' }

const hash = (value) => createHash('sha256').update(value).digest('hex').slice(0, 20)
const keyText = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
const normalizeType = (value) => /combo/i.test(value) ? /Type II/i.test(value) ? 'CCS2 + CHAdeMO + Type 2' : 'CCS2 + CHAdeMO' : /CCS/i.test(value) ? 'CCS2' : /Type-II AC|Type 2/i.test(value) ? 'Type 2' : /Bharat DC/i.test(value) ? 'Bharat DC-001' : /Bharat AC/i.test(value) ? 'Bharat AC-001' : /^LEV /i.test(value) ? value.trim() : null

export function prepareBeeImport(dataset, importedAt) {
  if (dataset?.schemaVersion !== 1 || !Array.isArray(dataset.rows) || !dataset.source?.url || !dataset.source?.sha256) throw new Error('Invalid reviewed BEE dataset')
  const sites = new Map(), rejected = []
  for (const row of dataset.rows) {
    const v = row.values
    if (!Array.isArray(v) || v.length !== 12 || v.some((value) => typeof value !== 'string')) { rejected.push({ reason: 'Malformed BEE row' }); continue }
    const [operator, , state, , city, address, latText, lngText, type, , powerText, quantityText] = v
    const location = { lat: Number(latText), lng: Number(lngText) }
    const region = latText.trim() && lngText.trim() ? regionForLocation(location) : null
    const connectorType = normalizeType(type)
    if (state !== 'Maharashtra' || !region || !operator.trim() || address.trim().length < 8 || !connectorType) {
      rejected.push({ page: row.page, row: row.row, reason: 'Outside Maharashtra envelope, invalid location, short address or unsupported connector' }); continue
    }
    const identity = [keyText(operator), keyText(address), location.lat.toFixed(6), location.lng.toFixed(6)].join('|')
    const sourceId = hash(identity)
    const site = sites.get(sourceId) ?? {
      schemaVersion: 1, id: `bee:${sourceId}`, name: `${operator} · ${address.split(',')[0].trim()}`,
      address, area: city, city, state, countryCode: 'IN', regionId: region.id, operator, location,
      isDemoData: false, publicationStatus: 'published',
      access: { type: 'unknown', notes: 'The report lists operator ownership, not public access. Confirm access and opening hours with the operator.' },
      sources: [{ provider: 'Bureau of Energy Efficiency (India)', stationId: `derived:${sourceId}`, dataProviderId: 'BEE',
        url: `${dataset.source.url}#page=${row.page}`, documentHash: dataset.source.sha256, recordLocator: '',
        importedAt, attribution: 'Source: Bureau of Energy Efficiency, Ministry of Power, Government of India. Charging-station compilation (PDF created February 2026).',
        license: { name: 'BEE reproduction policy — source acknowledgement required', url: dataset.source.policyUrl, redistributionAllowed: true } }],
      verification: { method: 'Listed in BEE station compilation; not independently field verified. No live operating or occupancy feed.' },
      evses: [], connectionGroups: [],
    }
    const id = hash(`${connectorType}|${powerText}`)
    const group = site.connectionGroups.find((g) => g.id === id)
    if (group) group.quantity = null // Repeated rows may be duplicates or separate equipment; never sum them.
    else site.connectionGroups.push({ id, connectorType, ratedPowerKw: Number(powerText), quantity: Number(quantityText), operationalStatus: { state: 'unknown' } })
    const locator = `p${row.page}:r${row.row}`
    site.sources[0].recordLocator += `${site.sources[0].recordLocator ? ', ' : ''}${locator}`
    sites.set(sourceId, site)
  }
  for (const [alias, canonical] of Object.entries(decisions.merges)) {
    const source = sites.get(alias), target = sites.get(canonical)
    if (!source || !target) continue
    target.sources[0].recordLocator += `, ${source.sources[0].recordLocator}`
    for (const group of source.connectionGroups) {
      const existing = target.connectionGroups.find((g) => g.id === group.id)
      if (existing) existing.quantity = null
      else target.connectionGroups.push(group)
    }
    sites.delete(alias)
  }
  const stations = [...sites.values()].map(normalizeStation).filter(Boolean)
  return { stations, rejected }
}
