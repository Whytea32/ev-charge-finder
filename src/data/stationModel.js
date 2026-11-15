import { isValidLocation } from '../utils/distance.js'

export const STATION_SCHEMA_VERSION = 1

const text = (value) => typeof value === 'string' ? value.trim() : ''
function identity(value) {
  const id = text(value)
  if (!id || id.length > 256) return ''
  if ([...id].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return ''
  try {
    encodeURIComponent(id)
    return id
  } catch {
    return ''
  }
}

const list = (value) => Array.isArray(value) ? value : []
const positive = (value) => Number.isFinite(value) && value > 0 ? value : null
const nonNegative = (value) => Number.isFinite(value) && value >= 0 ? value : null
const quantity = (value) => Number.isSafeInteger(value) && value > 0 ? value : null

export function safeSourceUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function timestamp(value) {
  if (typeof value !== 'string' || !/T.*(Z|[+-]\d{2}:\d{2})$/.test(value)) return null
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null
}

function normalizeTariff(tariff) {
  return {
    currency: text(tariff?.currency) || null,
    unit: text(tariff?.unit) || null,
    amount: nonNegative(tariff?.amount),
    notes: text(tariff?.notes) || null,
  }
}

function normalizeOperationalStatus(status) {
  return {
    state: ['operational', 'out-of-service'].includes(status?.state) ? status.state : 'unknown',
    observedAt: timestamp(status?.observedAt),
  }
}

function normalizeSources(sources) {
  return list(sources).filter((source) => text(source?.provider) && text(source?.stationId)).map((source) => ({
    provider: text(source.provider),
    stationId: text(source.stationId),
    dataProviderId: text(source.dataProviderId) || null,
    uuid: text(source.uuid) || null,
    recordLocator: text(source.recordLocator) || null,
    documentHash: text(source.documentHash) || null,
    operatorId: text(source.operatorId) || null,
    url: safeSourceUrl(source.url),
    // Import freshness and provider verification never populate our independent verification.
    importedAt: timestamp(source.importedAt),
    sourceUpdatedAt: timestamp(source.sourceUpdatedAt),
    sourceVerifiedAt: timestamp(source.sourceVerifiedAt),
    attribution: text(source.attribution) || null,
    license: {
      name: text(source.license?.name) || null,
      url: safeSourceUrl(source.license?.url),
      redistributionAllowed: source.license?.redistributionAllowed === true,
    },
  }))
}

function normalizeConnector(connector, isDemoData) {
  if (!identity(connector?.id)) return null
  return {
    id: text(connector.id),
    legacyId: isDemoData ? identity(connector.legacyId) || null : null,
    type: text(connector.type) || null,
    ratedPowerKw: positive(connector.ratedPowerKw),
    tariff: normalizeTariff(connector.tariff),
    demoStatus: isDemoData && ['available', 'occupied', 'offline'].includes(connector.demoStatus) ?
      connector.demoStatus : 'unknown',
  }
}

// IDs belong to the source model. Reject duplicate child IDs instead of inventing units.
function uniqueRecords(records, normalize) {
  const seen = new Set()
  return list(records).flatMap((record) => {
    const normalized = normalize(record)
    if (!normalized || seen.has(normalized.id)) return []
    seen.add(normalized.id)
    return [normalized]
  })
}

function upgradeLegacyDemo(record) {
  if (record?.isDemoData !== true || !Number.isSafeInteger(record.id) || record.id <= 0) return null
  return {
    schemaVersion: STATION_SCHEMA_VERSION,
    id: `demo:${record.id}`,
    legacyId: record.id,
    isDemoData: true,
    name: record.name,
    address: record.address,
    area: record.area,
    rating: record.rating,
    location: { lat: record.lat, lng: record.lng },
    publicationStatus: 'published',
    evses: list(record.chargers).filter((charger) => text(charger?.id)).map((charger) => ({
      id: charger.id,
      label: charger.label,
      connectors: [{
        id: charger.id,
        legacyId: charger.id,
        type: charger.connectorType,
        ratedPowerKw: charger.ratedPowerKw,
        tariff: { currency: 'INR', unit: 'kWh', amount: charger.pricePerKwh },
        demoStatus: charger.demoStatus,
      }],
    })),
  }
}

// Version 1 stores stable string IDs, location/access/provenance, identified EVSEs
// with connectors, and separate aggregate connectionGroups. Legacy demo aliases
// remain numeric in the view consumed by browser storage and existing routes.
export function normalizeStation(input) {
  const record = input?.schemaVersion === undefined ? upgradeLegacyDemo(input) : input
  if (!record || record.schemaVersion !== STATION_SCHEMA_VERSION || !identity(record.id)) return null
  const isDemoData = record.isDemoData === true
  const location = isValidLocation(record.location) ? record.location : null
  const model = {
    schemaVersion: STATION_SCHEMA_VERSION,
    id: text(record.id),
    legacyId: isDemoData && Number.isSafeInteger(record.legacyId) && record.legacyId > 0 ? record.legacyId : null,
    isDemoData,
    name: text(record.name) || 'Station name not listed',
    address: text(record.address) || 'Address not listed',
    area: text(record.area),
    regionId: text(record.regionId) || null,
    city: text(record.city) || null,
    state: text(record.state) || null,
    countryCode: text(record.countryCode) || null,
    operator: text(record.operator) || null,
    rating: nonNegative(record.rating) !== null && record.rating <= 5 ? record.rating : null,
    location: {
      lat: location?.lat ?? null,
      lng: location?.lng ?? null,
      accuracyMeters: nonNegative(record.location?.accuracyMeters),
    },
    access: {
      type: ['public', 'restricted', 'private'].includes(record.access?.type) ? record.access.type : 'unknown',
      hours: text(record.access?.hours) || null,
      notes: text(record.access?.notes) || null,
    },
    sources: normalizeSources(record.sources),
    verification: {
      verifiedAt: timestamp(record.verification?.verifiedAt),
      method: text(record.verification?.method) || null,
      evidenceUrl: safeSourceUrl(record.verification?.evidenceUrl),
    },
    publicationStatus: record.publicationStatus === 'published' ? 'published' : 'draft',
    evses: uniqueRecords(record.evses, (evse) => {
      if (!identity(evse?.id)) return null
      return {
        id: text(evse.id),
        label: text(evse.label) || null,
        operationalStatus: normalizeOperationalStatus(evse.operationalStatus),
        connectors: uniqueRecords(evse.connectors, (connector) => normalizeConnector(connector, isDemoData)),
      }
    }),
    connectionGroups: uniqueRecords(record.connectionGroups, (group) => {
      if (!identity(group?.id)) return null
      return {
        id: text(group.id),
        connectorType: text(group.connectorType) || null,
        ratedPowerKw: positive(group.ratedPowerKw),
        quantity: quantity(group.quantity),
        tariff: normalizeTariff(group.tariff),
        operationalStatus: normalizeOperationalStatus(group.operationalStatus),
      }
    }),
  }
  const legacyConnectorIds = model.evses.flatMap((evse) => evse.connectors.map((connector) => connector.legacyId)).filter(Boolean)
  if (new Set(legacyConnectorIds).size !== legacyConnectorIds.length) return null
  return model
}

export function normalizeStationDataset(records) {
  const stations = []
  const issues = []
  const aliases = new Set()
  if (!Array.isArray(records)) return { stations, issues: ['Station dataset must be an array.'] }
  records.forEach((record, index) => {
    const station = normalizeStation(record)
    if (!station) {
      issues.push(`Record ${index + 1} has an unsupported version or invalid identity.`)
      return
    }
    const stationAliases = [station.id, ...(station.legacyId === null ? [] : [String(station.legacyId)])]
    if (stationAliases.some((alias) => aliases.has(alias))) {
      issues.push(`Record ${index + 1} has a duplicate station identity.`)
      return
    }
    stationAliases.forEach((alias) => aliases.add(alias))
    stations.push(station)
  })
  return { stations, issues }
}
