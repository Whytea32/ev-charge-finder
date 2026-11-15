import test from 'node:test'
import assert from 'node:assert/strict'
import { transformOcm, prepareImport } from '../scripts/lib/ocm.js'
import { prepareBeeImport } from '../scripts/lib/bee.js'
import bee from '../scripts/data/bee-launch.json' with { type: 'json' }
import { toStationView } from '../src/data/stationAdapter.js'
import { normalizeStation } from '../src/data/stationModel.js'
import { compactSnapshot } from '../scripts/lib/snapshot.js'

const importedAt = '2026-11-15T00:00:00.000Z'
const record = {
  ID: 123, UUID: 'synthetic-test-only', SubmissionStatus: { IsLive: true },
  DataProvider: { ID: 1, IsOpenDataLicensed: true, License: 'CC BY 4.0' },
  AddressInfo: { Title: 'Synthetic source fixture', AddressLine1: 'Test only', Country: { ISOCode: 'IN' }, Latitude: 19.033, Longitude: 73.0297 },
  UsageType: { Title: 'Public - Membership Required' }, UsageCost: 'Check operator tariff',
  DateLastStatusUpdate: '2026-01-01T00:00:00Z',
  Connections: [{ ID: 456, ConnectionType: { Title: 'CCS (Type 2)' }, Quantity: 6, PowerKW: 60, StatusType: { IsOperational: true } }],
}
test('OCM records keep source identity, licence, dates and aggregate quantities without invented availability or prices', () => {
  const { station } = transformOcm(record, importedAt)
  assert.equal(station.id, 'ocm:123')
  assert.equal(station.regionId, 'navi-mumbai')
  assert.equal(station.access.type, 'restricted')
  assert.equal(station.evses.length, 0)
  assert.equal(station.connectionGroups.length, 1)
  assert.equal(station.connectionGroups[0].quantity, 6)
  assert.equal(station.verification.verifiedAt, null)
  assert.equal(station.sources[0].importedAt, importedAt)
  const view = toStationView(station)
  assert.equal(view.chargers.length, 1)
  assert.equal(view.chargers[0].demoStatus, 'unknown')
  assert.equal(view.chargers[0].pricePerKwh, null)
  assert.equal(view.chargers[0].connectorType, 'CCS2')
  assert.equal(view.chargers[0].canBookDemo, false)
})
test('OCM rejects unlicensed, unpublished, malformed, out-of-area and reviewed questionable records', () => {
  for (const value of [null, { ...record, DataProvider: { ID: 8, IsOpenDataLicensed: true, License: 'CC BY 4.0' } },
    { ...record, SubmissionStatus: {} }, { ...record, ID: 190068 },
    { ...record, AddressInfo: { ...record.AddressInfo, Latitude: 18.52, Longitude: 73.85 } },
    { ...record, AddressInfo: { ...record.AddressInfo, Latitude: '19.033' } },
    { ...record, AddressInfo: { ...record.AddressInfo, Country: { ISOCode: 'GB' } } },
  ]) assert.ok(transformOcm(value, importedAt).reason)
  assert.equal(prepareImport([record, record], importedAt).stations.length, 1)
})
test('BEE groups repeated rows, preserves provenance and ownership/access distinction', () => {
  const row = { page: 1, row: 1, values: ['Synthetic CPO', 'Private', 'Maharashtra', 'Thane', 'Navi Mumbai', 'Synthetic fixture address only', '19.033', '73.0297', 'CCS-II', '120', '60', '1'] }
  const input = { ...bee, rows: [row, { ...row, row: 2 }] }
  const { stations } = prepareBeeImport(input, importedAt)
  assert.equal(stations.length, 1)
  const station = stations[0]
  assert.equal(station.access.type, 'unknown')
  assert.equal(station.evses.length, 0)
  assert.equal(station.connectionGroups[0].quantity, null)
  assert.equal(station.connectionGroups[0].ratedPowerKw, 60)
  assert.equal(station.sources[0].recordLocator, 'p1:r1, p1:r2')
  assert.equal(station.sources[0].documentHash, bee.source.sha256)
  assert.equal(station.verification.verifiedAt, null)
  assert.equal(prepareBeeImport(input, '2026-11-16T00:00:00.000Z').stations[0].id, station.id)
})
test('reviewed BEE catalogue covers both launch regions with stable unique IDs and no live-status claims', () => {
  const { stations } = prepareBeeImport(bee, importedAt)
  assert.ok(stations.some((s) => s.regionId === 'mumbai'))
  assert.ok(stations.some((s) => s.regionId === 'navi-mumbai'))
  assert.equal(new Set(stations.map((s) => s.id)).size, stations.length)
  for (const station of stations) {
    assert.deepEqual(normalizeStation(compactSnapshot(station)), station)
    assert.equal(station.isDemoData, false)
    assert.equal(station.sources[0].license.redistributionAllowed, true)
    assert.equal(station.evses.length, 0)
    for (const group of station.connectionGroups) assert.equal(group.operationalStatus.state, 'unknown')
  }
  assert.equal(stations.filter((s) => s.location.lat === 19.086163 && s.location.lng === 72.88937).length, 1)
})
