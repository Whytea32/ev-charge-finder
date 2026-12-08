import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, documentId, getDoc, getDocs, limit, orderBy, query, setDoc, startAfter, updateDoc, where, writeBatch } from 'firebase/firestore'
import { readPagedDocuments } from '../src/data/catalogPaging.js'
import { createCatalogReader } from '../src/data/firebaseStations.js'
import * as sdk from 'firebase/firestore'

test('Firestore exposes published stations and denies all client writes/private data', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async t => {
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
    await t.test('published catalogue pagination crosses 500 without exposing drafts or needing larger queries',async()=>{
      await env.withSecurityRulesDisabled(async context=>{
        const db=context.firestore()
        for(let start=0;start<501;start+=400){
          const batch=writeBatch(db)
          for(let i=start;i<Math.min(start+400,501);i++){const id='test:page-'+String(i).padStart(4,'0');batch.set(doc(db,'stations',id),{id,publicationStatus:'published'})}
          await batch.commit()
        }
      })
      const db=env.unauthenticatedContext().firestore()
      const documents=await readPagedDocuments(async(cursor,size)=>{
        const filters=[where('publicationStatus','==','published'),orderBy(documentId()),limit(size)]
        if(cursor)filters.push(startAfter(cursor))
        return (await getDocs(query(collection(db,'stations'),...filters))).docs
      })
      assert.equal(documents.length,502)
      assert.ok(documents.every(d=>d.id!=='test:draft'))
      assert.equal((await createCatalogReader(db,sdk).stations()).length,502)
    })
    await t.test('discovery avoids statewide development reads; only the selected station settings are fetched',async()=>{
      await env.withSecurityRulesDisabled(async context=>{
        const db=context.firestore()
        await setDoc(doc(db,'bookingConfig','public'),{developmentMode:true})
        await setDoc(doc(db,'chargerSettings','selected-normal'),{stationId:'test:selected'})
        for(let start=0;start<503;start+=400){
          const batch=writeBatch(db)
          for(let i=start;i<Math.min(start+400,503);i++)batch.set(doc(db,'developmentChargerSettings','test:setting-'+String(i).padStart(4,'0')),{stationId:i<2?'test:selected':'test:unopened'})
          await batch.commit()
        }
      })
      const reader=createCatalogReader(env.unauthenticatedContext().firestore(),sdk)
      const global=await reader.settings()
      assert.equal(global.developmentMode,true)
      assert.equal(global.settings.length,1)
      const selected=await reader.settings('test:selected',true)
      assert.equal(selected.settings.length,3)
      assert.ok(selected.settings.every(s=>s.stationId==='test:selected'))
      await assert.rejects(reader.settings('test:selected',false),/mode changed/)
    })
  } finally { await env.cleanup() }
})
