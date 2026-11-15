import { spawn } from 'node:child_process'
// Avoid the test-* filename pattern: npm test must not start a database process.
if (!/^(127\.0\.0\.1|localhost):8080$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('Database integration tests require the local emulator')
for (const args of [['scripts/seed-emulator.mjs'], ['scripts/verify-emulator.mjs'], ['--test', 'tests/firestore.rules.test.js']]) {
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit', env: process.env })
    child.on('error', reject); child.on('exit', resolve)
  })
  if (code !== 0) process.exit(code || 1)
}
