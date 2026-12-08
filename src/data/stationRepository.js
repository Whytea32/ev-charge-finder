import records from './stations.json' with { type: 'json' }
import published from './publishedStations.json' with { type: 'json' }
import { normalizeStationDataset } from './stationModel.js'
import { toStationView } from './stationAdapter.js'
import { applyChargerSettings } from '../utils/cloudBookings.js'

const dataset = normalizeStationDataset(records)
const archived = dataset.stations.map((model) => ({ ...toStationView(model), archived: true }))
let models = normalizeStationDataset(published.stations).stations
const stations = models.filter((station) => station.publicationStatus === 'published' && !station.isDemoData).map(toStationView)
let current = stations
let known = [...stations, ...archived]
let chargerSettings = []
let developmentMode = false

export function setChargerSettings(records, mode = developmentMode) {
  developmentMode = mode === true
  chargerSettings = Array.isArray(records) ? records : []
  current = applyChargerSettings(models.map(toStationView), chargerSettings, developmentMode)
  known = [...current, ...archived]
  return current
}

export const snapshotGeneratedAt = published.generatedAt
export function getArchivedStations() { return archived }
export function getArchivedModels() { return dataset.stations }
export function getKnownStations() { return known }
export function setPublishedStations(records) {
  const result = normalizeStationDataset(records)
  const reserved = new Set(archived.flatMap((s) => [String(s.id), s.canonicalId]))
  if (result.issues.length || result.stations.some((s) => s.publicationStatus !== 'published' || s.isDemoData || reserved.has(s.id))) throw new Error('Invalid published station catalogue')
  models = result.stations
  return setChargerSettings(chargerSettings)
}

// Consumers treat these stable snapshots as read-only.
export function getStations() {
  return current
}

export function getStationModels() {
  return models
}

export function getStationById(id) {
  return known.find((station) => station.id === id || String(station.id) === id || station.canonicalId === id)
}
