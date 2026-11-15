import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore'

test('Firestore exposes published stations and denies all client writes/private data', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  assert.match(host, /^(127\.0\.0\.1|localhost):8080$/, 'Rules tests must run only against the local emulator')
  const env = await initializeTestEnvironment({ projectId: 'demo-voltgrid', firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') } })
  try {
    await env.clearFirestore() // Isolated demo-voltgrid emulator only; never cloud.
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'stations', 'test:published'), { id: 'test:published', publicationStatus: 'published' })
      await setDoc(doc(db, 'stations', 'test:draft'), { id: 'test:draft', publicationStatus: 'draft' })
      await setDoc(doc(db, 'importRuns', 'private'), { source: 'test' })
    })
    for (const db of [env.unauthenticatedContext().firestore(), env.authenticatedContext('ordinary-user').firestore()]) {
      await assertSucceeds(getDoc(doc(db, 'stations', 'test:published')))
      const published = await assertSucceeds(getDocs(query(collection(db, 'stations'), where('publicationStatus', '==', 'published'), limit(501))))
      assert.equal(published.size, 1)
      await assertFails(getDoc(doc(db, 'stations', 'test:draft')))
      await assertFails(getDocs(collection(db, 'stations')))
      await assertFails(getDocs(query(collection(db, 'stations'), where('publicationStatus', '==', 'published'))))
      await assertFails(getDocs(query(collection(db, 'stations'), where('publicationStatus', '==', 'published'), limit(502))))
      await assertFails(getDoc(doc(db, 'importRuns', 'private')))
      await assertFails(setDoc(doc(db, 'stations', 'new'), { publicationStatus: 'published' }))
      await assertFails(updateDoc(doc(db, 'stations', 'test:published'), { name: 'altered' }))
      await assertFails(deleteDoc(doc(db, 'stations', 'test:published')))
      await assertFails(setDoc(doc(db, 'bookings', 'new'), { stationId: 'test:published' }))
    }
  } finally { await env.cleanup() }
})
