import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { getFirestore, connectFirestoreEmulator, collection, getDocs, query, where, limit } from 'firebase/firestore/lite'
import snapshot from '../src/data/publishedStations.json' with { type: 'json' }
import { normalizeStationDataset } from '../src/data/stationModel.js'

assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):8080$/)
const app = initializeApp({ projectId: 'demo-voltgrid', apiKey: 'demo-key' })
try {
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  const result = await getDocs(query(collection(db, 'stations'), where('publicationStatus', '==', 'published'), limit(501)))
  const normalized = normalizeStationDataset(result.docs.map((d) => d.data()))
  assert.deepEqual(normalized.issues, [])
  assert.equal(normalized.stations.length, snapshot.stations.length)
  assert.deepEqual(normalized.stations.map((s) => s.id).sort(), snapshot.stations.map((s) => s.id).sort())
  console.log(`Emulator server seed → anonymous client → normalized rendering model: ${result.size} stations passed.`)
} finally { await deleteApp(app) }
