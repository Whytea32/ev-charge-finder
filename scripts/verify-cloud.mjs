import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { collection, documentId, getDocs, getFirestore, limit, orderBy, query, setLogLevel, startAfter, where } from 'firebase/firestore/lite'
import { normalizeStationDataset } from '../src/data/stationModel.js'
import { MAX_CATALOG_RECORDS, readPagedDocuments } from '../src/data/catalogPaging.js'

process.loadEnvFile('.env.local')
setLogLevel('silent') // Expected permission failures should not log public web config.
if (process.env.VITE_FIREBASE_PROJECT_ID !== 'voltgrid-82e86' || process.env.FIRESTORE_EMULATOR_HOST) throw new Error('This read-only check expects the configured cloud project')
const app = initializeApp({ apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }, 'anonymous-verification')
try {
  const db = getFirestore(app)
  let pages=0
  const documents=await readPagedDocuments(async(cursor,size)=>{
    const constraints=[where('publicationStatus','==','published'),orderBy(documentId()),limit(size)]
    if(cursor)constraints.push(startAfter(cursor))
    pages++
    return (await getDocs(query(collection(db,'stations'),...constraints))).docs
  })
  const normalized = normalizeStationDataset(documents.map((d) => d.data()))
  assert.equal(normalized.issues.length, 0)
  assert.ok(documents.length > 0 && documents.length <= MAX_CATALOG_RECORDS)
  assert.ok(normalized.stations.every((s) => !s.isDemoData))
  for (const path of ['stations', 'importRuns', 'bookings', 'reservations', 'reservationLocks', 'reservationLimits', 'adminRoles']) {
    await assert.rejects(getDocs(query(collection(db, path), limit(1))), (error) => error.code === 'permission-denied')
  }
  console.log(JSON.stringify({ project: app.options.projectId, anonymousPublishedRead: 'passed', privateAndUnfilteredReads: 'denied', count: documents.length, pages, regions: normalized.stations.reduce((r, s) => ({ ...r, [s.regionId]: (r[s.regionId] || 0) + 1 }), {}) }))
} finally { await deleteApp(app) }
