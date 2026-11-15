import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import published from '../src/data/publishedStations.json' with { type: 'json' }

if (!/^(127\.0\.0\.1|localhost):8080$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('Set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080. Cloud seeding is prohibited.')
const app = initializeApp({ projectId: 'demo-voltgrid' })
const db = getFirestore(app)
for (let i = 0; i < published.stations.length; i += 400) {
  const batch = db.batch()
  for (const station of published.stations.slice(i, i + 400)) batch.set(db.collection('stations').doc(station.id), station)
  await batch.commit()
}
console.log(`Seeded ${published.stations.length} source-listed stations into local demo-voltgrid only.`)
await db.terminate()
