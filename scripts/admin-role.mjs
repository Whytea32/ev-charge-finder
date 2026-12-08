import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const args = process.argv.slice(2)
const value = (name) => args.includes(name) ? args[args.indexOf(name)+1] : ''
const projectId = value('--project')
const email = value('--email')
const grant = args.includes('--grant')
const revoke = args.includes('--revoke')
if (!['voltgrid-82e86','demo-voltgrid'].includes(projectId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || grant === revoke) throw new Error('Use --project voltgrid-82e86|demo-voltgrid --email <existing-verified-account> and exactly one of --grant or --revoke. Add --apply to change the role; otherwise this is a dry run.')
const local = projectId === 'demo-voltgrid'
if (local && (!/^(127\.0\.0\.1|localhost):8080$/.test(process.env.FIRESTORE_EMULATOR_HOST||'') || !/^(127\.0\.0\.1|localhost):9099$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''))) throw new Error('Local role setup needs both localhost Firestore and Auth emulators.')
if (!local && (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST)) throw new Error('Cloud role setup cannot use emulator overrides.')
const app = initializeApp({ projectId, ...(!local ? { credential: applicationDefault() } : {}) })
const auth = getAuth(app)
const db = getFirestore(app)
try {
  const user = await auth.getUserByEmail(email)
  if (grant && (!user.emailVerified || user.disabled)) {
    console.error('Admin grants require an enabled, verified account. No role was changed.')
    process.exitCode = 1
  } else {
    const roleRef = db.collection('adminRoles').doc(user.uid)
    const role = await roleRef.get()
    if (!args.includes('--apply')) {
      console.log(JSON.stringify({ project: projectId, action: grant?'grant':'revoke', dryRun: true, accountFound: true, emailVerified: user.emailVerified, currentClaim: user.customClaims?.admin === true, activeRole: role.exists && role.data().active === true }))
    } else {
      const claims = { ...user.customClaims }
      if (grant) {
        claims.admin = true
        await auth.setCustomUserClaims(user.uid,claims)
        await roleRef.set({ active: true, updatedAt: FieldValue.serverTimestamp() })
      } else {
        await roleRef.set({ active: false, updatedAt: FieldValue.serverTimestamp() })
        delete claims.admin
        await auth.setCustomUserClaims(user.uid,claims)
        await auth.revokeRefreshTokens(user.uid)
      }
      console.log(JSON.stringify({ project: projectId, action: grant?'grant':'revoke', applied: true, refreshAccountAccess: true }))
    }
  }
} catch (error) {
  // Admin SDK errors can contain HTTP authorization headers in nested causes.
  // Never print the error object, cause, response, stack, or request config.
  const safeCodes = { 'auth/configuration-not-found': 'Initialize Firebase Authentication and enable a sign-in provider before assigning roles.',
    'auth/insufficient-permission': 'The server account lacks permission to manage Firebase Authentication.',
    'auth/user-not-found': 'The account must sign up and verify its email before receiving an admin role.' }
  const code = typeof error.code === 'string' && /^[a-z0-9/_.-]+$/i.test(error.code) ? error.code : ''
  console.error(`Admin role setup failed: ${safeCodes[code] || (code ? code : 'Check that the account is verified, enabled and signed in, and that the server account has the required permissions.')} No credentials are included in this diagnostic.`)
  process.exitCode = 1
} finally { await db.terminate() }
