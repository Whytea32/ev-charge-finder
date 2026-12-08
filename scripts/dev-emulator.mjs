import { createServer } from 'vite'

// Process-local overrides; .env.local and the cloud project are left intact.
process.env.VITE_USE_FIREBASE_EMULATOR = 'true'
process.env.VITE_FIREBASE_PROJECT_ID = 'demo-voltgrid'
process.env.VITE_FIREBASE_API_KEY = 'demo-key'
process.env.VITE_FIREBASE_APP_ID = 'demo-web-app'
process.env.VITE_FIREBASE_AUTH_DOMAIN = 'demo-voltgrid.firebaseapp.com'
const server = await createServer({ server: { host: '127.0.0.1' } })
await server.listen()
server.printUrls()
