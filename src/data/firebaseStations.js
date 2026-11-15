import { initializeApp, getApps } from 'firebase/app'
import { getFirestore, connectFirestoreEmulator, collection, getDocs, limit, query, where } from 'firebase/firestore/lite'

let database
function getDatabase() {
  if (database) return database
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  }
  const emulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true'
  if (!config.projectId || (!config.apiKey && !emulator)) throw new Error('Cloud configuration is missing')
  if (emulator && (!import.meta.env.DEV || !config.projectId.startsWith('demo-'))) throw new Error('Emulator requires a demo project in development')
  const app = getApps().find((app) => app.name === 'station-catalogue') ?? initializeApp(config, 'station-catalogue')
  database = getFirestore(app)
  if (emulator) connectFirestoreEmulator(database, '127.0.0.1', 8080)
  return database
}

export async function fetchPublishedStations() {
  // Bounded read for the two launch regions. No public writes or provider API keys.
  const result = await getDocs(query(collection(getDatabase(), 'stations'), where('publicationStatus', '==', 'published'), limit(501)))
  if (result.size > 500) throw new Error('Catalogue exceeds the launch read limit')
  return result.docs.map((doc) => {
    const data = doc.data()
    if (doc.id !== data.id) throw new Error('Station identity mismatch')
    return data
  })
}
