import { getApps, initializeApp } from 'firebase/app'

export const usingEmulators = import.meta.env?.VITE_USE_FIREBASE_EMULATOR === 'true'
export function getFirebaseApp() {
  const config = { apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID, appId: import.meta.env.VITE_FIREBASE_APP_ID }
  if (!config.projectId || (!config.apiKey && !usingEmulators)) throw new Error('Cloud configuration is missing')
  if (usingEmulators && (!import.meta.env.DEV || !config.projectId.startsWith('demo-'))) throw new Error('Emulator requires a demo project in development')
  return getApps().find((app) => app.name === 'station-catalogue') ?? initializeApp(config, 'station-catalogue')
}
