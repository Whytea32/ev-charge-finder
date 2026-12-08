import { spawn } from 'node:child_process'
// Avoid the test-* filename pattern: npm test must not start a database process.
if (!/^(127\.0\.0\.1|localhost):8080$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('Database integration tests require the local emulator')
// Clear only the named disposable namespace so repeated checks against an
// already-running emulator do not retain a previous test station.
const cleared=await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-voltgrid/databases/(default)/documents`,{method:'DELETE',signal:AbortSignal.timeout(30000)})
if(!cleared.ok)throw new Error('Could not reset the isolated demo-voltgrid test database')
for (const args of [['scripts/seed-emulator.mjs'], ['scripts/verify-emulator.mjs'], ['--test', '--test-concurrency=1', 'tests/firestore.rules.test.js', 'tests/reservations.rules.test.js', 'tests/email-auth.emulator.test.js']]) {
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit', env: process.env })
    child.on('error', reject); child.on('exit', resolve)
  })
  if (code !== 0) process.exit(code || 1)
}
