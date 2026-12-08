import { normalizeStation } from '../../src/data/stationModel.js'
import { isMaharashtraState, regionForLocation } from '../../src/data/coverage.js'
import decisions from '../data/ocm-review-decisions.json' with { type: 'json' }

const clean = (value) => typeof value === 'string' ? value.trim() : ''
const iso = (value) => value && Number.isFinite(Date.parse(value)) ? new Date(value.endsWith('Z') || /[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`).toISOString() : null

export function transformOcm(record, importedAt) {
  if (decisions[record?.ID]) return { reason: decisions[record.ID] }
  const provider = record?.DataProvider
  // Explicit allowlist: third-party records have different redistribution terms.
  if (provider?.ID !== 1 || provider.IsOpenDataLicensed !== true || !/CC BY 4\.0/.test(provider.License ?? '')) return { reason: 'License needs review' }
  if (record.SubmissionStatus?.IsLive !== true) return { reason: 'Source publication is not confirmed' }
  const address = record.AddressInfo
  if (!Number.isSafeInteger(record.ID) || record.ID <= 0 || address?.Country?.ISOCode !== 'IN') return { reason: 'Invalid identity or country' }
  const location = { lat: address.Latitude, lng: address.Longitude }
  const region = regionForLocation(location)
  if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng) || !region || !clean(address.Title)) return { reason: 'Outside coverage or incomplete location' }
  const state = clean(address.StateOrProvince)
  if (!isMaharashtraState(state) && (state || !['mumbai','navi-mumbai'].includes(region.id))) return { reason: 'Maharashtra source state not established' }
  // A provider configuration/quantity is not an identified, bookable physical EVSE.
  const connectionGroups = (Array.isArray(record.Connections) ? record.Connections : []).flatMap((connection) => {
    if (!Number.isSafeInteger(connection.ID)) return []
    const title = clean(connection.ConnectionType?.Title)
    const connectorType = /CCS.*(Type 2|Combo 2)/i.test(title) ? 'CCS2' : /CHAdeMO/i.test(title) ? 'CHAdeMO' : /Type 2/i.test(title) ? 'Type 2' : title || null
    return [{ id: `ocm-connection:${connection.ID}`, connectorType, ratedPowerKw: connection.PowerKW, quantity: connection.Quantity,
      tariff: { notes: clean(record.UsageCost) || null },
      operationalStatus: { state: connection.StatusType?.IsOperational === true ? 'operational' : connection.StatusType?.IsOperational === false ? 'out-of-service' : 'unknown', observedAt: iso(record.DateLastStatusUpdate) } }]
  })
  const usage = clean(record.UsageType?.Title)
  const station = normalizeStation({
    schemaVersion: 1, id: `ocm:${record.ID}`, isDemoData: false, publicationStatus: 'published',
    name: address.Title, area: clean(address.Town) || region.name,
    address: [address.AddressLine1, address.AddressLine2, address.Town, address.Postcode].map(clean).filter(Boolean).join(', ') || address.Title,
    location, regionId: region.id, city: clean(address.Town) || region.name, state: 'Maharashtra', countryCode: 'IN',
    operator: clean(record.OperatorInfo?.Title) || null,
    access: { type: /private/i.test(usage) ? 'private' : /membership|notice|key/i.test(usage) ? 'restricted' : /^public/i.test(usage) ? 'public' : 'unknown', notes: [usage, clean(address.AccessComments)].filter(Boolean).join(' · ') || null },
    sources: [{ provider: 'Open Charge Map', stationId: String(record.ID), dataProviderId: String(provider.ID), uuid: clean(record.UUID), operatorId: record.OperatorID == null ? null : String(record.OperatorID),
      url: `https://openchargemap.org/site/poi/details/${record.ID}`, importedAt,
      sourceUpdatedAt: iso(record.DateLastStatusUpdate), sourceVerifiedAt: iso(record.DateLastVerified),
      attribution: 'Open Charge Map Contributors', license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', redistributionAllowed: true } }],
    verification: { method: 'Source listing; not independently field verified' }, evses: [], connectionGroups,
  })
  return station ? { station } : { reason: 'Invalid normalized model' }
}

export function prepareImport(records, importedAt) {
  const seen = new Set(), stations = [], rejected = []
  for (const record of records) {
    if (seen.has(record?.ID)) continue
    seen.add(record?.ID)
    const result = transformOcm(record, importedAt)
    if (result.station) stations.push(result.station)
    else rejected.push({ sourceId: record?.ID ?? null, reason: result.reason })
  }
  stations.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
  return { stations, rejected }
}
