import { mkdir, writeFile, readFile, rename } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { REGIONS } from '../src/data/coverage.js'
import { prepareImport } from './lib/ocm.js'
import { prepareBeeImport } from './lib/bee.js'
import { compactSnapshot } from './lib/snapshot.js'
import { getDistanceKm } from '../src/utils/distance.js'

try { process.loadEnvFile('.env.local') } catch { /* environment variables also supported */ }
const publish = process.argv.includes('--publish')
const project = process.env.GOOGLE_CLOUD_PROJECT
if (!process.env.OCM_API_KEY) throw new Error('Set OCM_API_KEY in .env.local (never VITE_OCM_API_KEY).')
if (publish && project !== 'voltgrid-82e86') throw new Error('Publication requires the intended GOOGLE_CLOUD_PROJECT=voltgrid-82e86.')
if (process.env.FIRESTORE_EMULATOR_HOST) throw new Error('This real-data importer expects cloud Firestore; use the emulator seed command for local tests.')
const importedAt = new Date().toISOString()
const records = []
for (const region of REGIONS) {
  let cursor = 0
  for (let page = 0; page < 20; page++) {
    const b = region.bounds
    const params = new URLSearchParams({ output: 'json', countrycode: 'IN', boundingbox: `(${b.north},${b.west}),(${b.south},${b.east})`, maxresults: '500', compact: 'false', verbose: 'false', opendata: 'true', sortby: 'id_asc', greaterthanid: String(cursor), client: 'EVChargeFinder' })
    const response = await fetch(`https://api.openchargemap.io/v3/poi/?${params}`, { headers: { 'X-API-Key': process.env.OCM_API_KEY, 'User-Agent': 'EVChargeFinder/1.0 (+https://ev-charge-finder-flame.vercel.app/)' }, signal: AbortSignal.timeout(45000) })
    if (!response.ok) throw new Error(`OCM request failed (${response.status}); no publication performed.`)
    const batch = await response.json()
    if (!Array.isArray(batch)) throw new Error('Unexpected OCM response')
    records.push(...batch)
    if (batch.length < 500) break
    const next = Math.max(...batch.map((record) => record.ID))
    if (!Number.isSafeInteger(next) || next <= cursor || page === 19) throw new Error('OCM pagination incomplete; refusing publication.')
    cursor = next
  }
}
const ocm = prepareImport(records, importedAt)
const beeDataset = JSON.parse(await readFile('scripts/data/bee-launch.json', 'utf8'))
const bee = prepareBeeImport(beeDataset, importedAt)
const stations = [...ocm.stations, ...bee.stations]
const rejected = [...ocm.rejected, ...bee.rejected]
if (!stations.length || REGIONS.some((region) => !stations.some((station) => station.regionId === region.id))) throw new Error('Import must contain valid records for both regions; refusing empty/incomplete publication.')
if (stations.length > 500) throw new Error('Launch catalogue exceeds the bounded client read budget. Implement regional pagination before expanding publication.')
const duplicateCandidates = []
for (let i = 0; i < stations.length; i++) for (let j = i + 1; j < stations.length; j++) {
  const a = stations[i], b = stations[j]
  const distanceKm = getDistanceKm(a.location, b.location)
  if (distanceKm <= 0.075) duplicateCandidates.push({ ids: [a.id, b.id], distanceMeters: Math.round(distanceKm * 1000), review: 'Proximity only; may be different equipment or addresses. No automatic merge.' })
}
await mkdir('.local/imports', { recursive: true })
await writeFile('.local/imports/ocm-review.json', JSON.stringify({ importedAt, received: records.length, stations, rejected, duplicateCandidates }, null, 2))
const summary = { importedAt, received: records.length, accepted: stations.length, rejected: rejected.length, regions: Object.fromEntries(REGIONS.map((r) => [r.id, stations.filter((s) => s.regionId === r.id).length])) }
if (publish) {
  const { initializeApp, applicationDefault } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  const app = initializeApp({ credential: applicationDefault(), projectId: project })
  const db = getFirestore(app)
  const refs = stations.map((station) => db.collection('stations').doc(station.id))
  const existing = await db.getAll(...refs)
  let batch = db.batch()
  let writes = 0
  let pending = 0
  const runRef = db.collection('importRuns').doc(randomUUID())
  await runRef.set({ ...summary, status: 'started', sources: ['Open Charge Map', 'Bureau of Energy Efficiency (India)'] })
  try {
  for (let i = 0; i < stations.length; i++) {
    const station = stations[i]
    const content = { ...station, sources: station.sources.map(({ importedAt: _time, ...source }) => source) }
    const contentHash = createHash('sha256').update(JSON.stringify(content)).digest('hex')
    if (existing[i].data()?.contentHash === contentHash) {
      station.sources = existing[i].data().sources
      continue
    }
    writes++
    batch.set(refs[i], { ...station, contentHash })
    pending++
    if (pending === 400) { await batch.commit(); batch = db.batch(); pending = 0 }
  }
  batch.set(runRef, { ...summary, writes, sources: ['Open Charge Map', 'Bureau of Energy Efficiency (India)'], status: 'completed', rejected, duplicateCandidates })
  await batch.commit()
  } catch (error) {
    await runRef.set({ status: 'incomplete', attemptedWrites: writes, retryRequired: true }, { merge: true }).catch(() => {})
    throw error
  }
  const snapshot = JSON.stringify({ schemaVersion: 1, generatedAt: importedAt, stations: stations.map(compactSnapshot) }, null, 2) + '\n'
  await writeFile('src/data/publishedStations.json.tmp', snapshot)
  await rename('src/data/publishedStations.json.tmp', 'src/data/publishedStations.json')
  console.log(JSON.stringify({ ...summary, writes, project, published: true }))
  await db.terminate()
} else {
  console.log(JSON.stringify({ ...summary, published: false, review: '.local/imports/ocm-review.json', next: 'Review records, then run npm run stations:import -- --publish' }))
}
