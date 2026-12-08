import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import * as sdk from 'firebase/firestore'
import fixture from './fixtures/station-v1.json' with { type: 'json' }
import { createReservationStore } from '../src/data/reservationStore.js'
import { toStationView } from '../src/data/stationAdapter.js'
import { normalizeStation } from '../src/data/stationModel.js'
import { bookingDates, slotTimestamp } from '../src/utils/bookingTime.js'
import { developmentChargerSetting, lockIdFor, reservationSlots, settingIdFor } from '../src/utils/cloudBookings.js'

test('instant bookings, availability, admin overrides and development isolation are enforced by rules', {skip:!process.env.FIRESTORE_EMULATOR_HOST}, async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^(127\.0\.0\.1|localhost):8080$/)
  const env=await initializeTestEnvironment({projectId:'demo-voltgrid',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}})
  const model={...fixture,id:'test:booking-station'}, station=toStationView(normalizeStation(model)), charger=station.chargers[0]
  const identity=(uid,verified=true)=>({uid,email:uid+'@example.test',emailVerified:verified})
  const context=(uid,admin=false,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:verified,admin}).firestore()
  const owner=identity('customer'), userDb=context('customer'), adminDb=context('admin',true)
  const store=createReservationStore(userDb,sdk), adminStore=createReservationStore(adminDb,sdk)
  const draft={date:bookingDates()[1],time:'08:00',durationMinutes:120}
  const config={stationId:station.id,chargerId:charger.id,ratedPowerKw:60,pricePerKwh:20,connectorType:'CCS2',operationalStatus:'operational',note:'Synthetic emulator equipment only',equipmentReference:'TEST-UNIT-1',equipmentVerified:true,bookingEnabled:true}
  const raw=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()))
  const reset=uid=>raw(db=>sdk.deleteDoc(sdk.doc(db,'reservationLimits',uid)))
  const load=async id=>(await sdk.getDoc(sdk.doc(userDb,'reservations',id))).data()
  const create=(id,data=draft,user=owner,db=userDb,otherCharger=charger.id)=>createReservationStore(db,sdk).createRequest(user,station.id,otherCharger,data,id)
  try {
    await env.clearFirestore()
    await raw(async db=>{
      await sdk.setDoc(sdk.doc(db,'stations',station.id),model)
      await sdk.setDoc(sdk.doc(db,'adminRoles','admin'),{active:true})
    })
    await t.test('only active verified admins configure equipment and development mode',async()=>{
      await assertSucceeds(adminStore.saveChargerSetting(config,'admin'))
      await assertFails(createReservationStore(userDb,sdk).saveChargerSetting(config,owner.uid,1))
      await assertFails(createReservationStore(context('fake',true),sdk).saveChargerSetting(config,'fake',1))
      await assertFails(sdk.setDoc(sdk.doc(userDb,'adminRoles','customer'),{active:true}))
      await assertFails(store.setDevelopmentMode(true))
      await assertSucceeds(adminStore.setDevelopmentMode(false))
      await assertFails(sdk.updateDoc(sdk.doc(adminDb,'stations',station.id),{name:'overwrite import'}))
    })
    await t.test('customers instantly confirm a 120-minute booking with all private and public locks',async()=>{
      await assertSucceeds(create('instant-first-001'))
      const b=await load('instant-first-001')
      assert.equal(b.schemaVersion,2); assert.equal(b.status,'confirmed'); assert.equal(b.developmentOnly,false)
      for(const slot of reservationSlots(b)){
        const id=lockIdFor(b.resourceId,slot)
        assert.equal((await sdk.getDoc(sdk.doc(adminDb,'reservationLocks',id))).data().reservationId,'instant-first-001')
        const publicSlot=(await sdk.getDoc(sdk.doc(env.unauthenticatedContext().firestore(),'slotAvailability',id))).data()
        assert.deepEqual(Object.keys(publicSlot).sort(),['resourceId','slotMs'])
      }
      await assertSucceeds(create('instant-first-001'))
      await assert.rejects(create('instant-too-soon'),/one minute/)
      await assertFails(sdk.getDoc(sdk.doc(context('other'),'reservations','instant-first-001')))
      await assertFails(sdk.getDocs(sdk.query(sdk.collection(userDb,'reservations'),sdk.limit(50))))
      await assertSucceeds(sdk.getDocs(sdk.query(sdk.collection(userDb,'reservations'),sdk.where('ownerUid','==','customer'),sdk.limit(50))))
      assert.equal((await store.availability(b.resourceId,draft.date)).length,4)
    })
    await t.test('occupied slots fail immediately; adjacent slots remain available',async()=>{
      await assert.rejects(create('instant-overlap-002',{...draft,time:'08:30',durationMinutes:30},identity('other'),context('other')),/just booked/)
      await assertSucceeds(create('instant-adjacent-003',{...draft,time:'10:00',durationMinutes:30},identity('other'),context('other')))
    })
    await t.test('concurrent customer bookings cannot both confirm overlapping slots',async()=>{
      const results=await Promise.allSettled([
        create('instant-race-one',{...draft,time:'12:00',durationMinutes:60},identity('race-one'),context('race-one')),
        create('instant-race-two',{...draft,time:'12:30',durationMinutes:60},identity('race-two'),context('race-two')),
      ])
      assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
    })
    await t.test('owner cancellation atomically frees capacity; strangers and partial releases fail',async()=>{
      const b=await load('instant-first-001'), slot=reservationSlots(b)[0]
      await assertFails(createReservationStore(context('stranger'),sdk).processRequest('instant-first-001','cancelled','stranger'))
      await assertFails(sdk.deleteDoc(sdk.doc(userDb,'reservationLocks',lockIdFor(b.resourceId,slot))))
      await assertFails(sdk.deleteDoc(sdk.doc(userDb,'slotAvailability',lockIdFor(b.resourceId,slot))))
      await assertFails(sdk.updateDoc(sdk.doc(userDb,'reservations','instant-first-001'),{status:'cancelled',processedBy:'customer',updatedAt:sdk.serverTimestamp()}))
      await assertSucceeds(store.processRequest('instant-first-001','cancelled','customer'))
      assert.equal((await store.availability(b.resourceId,draft.date)).includes(slot),false)
      await reset('other')
      await assertSucceeds(create('instant-released-004',{...draft,time:'08:30',durationMinutes:30},identity('other'),context('other')))
    })
    await t.test('admin rescheduling releases old slots, preserves intersecting slots, and checks conflicts',async()=>{
      await reset('customer')
      await create('reschedule-full-005',{...draft,time:'14:00',durationMinutes:120})
      await assert.rejects(store.reschedule('reschedule-full-005',{...draft,time:'17:00'},'customer','Unauthorized move'))
      await assert.rejects(adminStore.reschedule('reschedule-full-005',{...draft,time:'17:00'},'admin',''),/reason/)
      await assertSucceeds(adminStore.reschedule('reschedule-full-005',{...draft,time:'17:00'},'admin','Maintenance schedule update'))
      let b=await load('reschedule-full-005')
      assert.equal(b.startAtMs,slotTimestamp(draft.date,'17:00'))
      assert.equal((await store.availability(b.resourceId,draft.date)).includes(slotTimestamp(draft.date,'14:00')),false)
      await assertSucceeds(adminStore.reschedule('reschedule-full-005',{...draft,time:'17:30'},'admin','Shift by thirty minutes'))
      b=await load('reschedule-full-005')
      assert.equal(b.startAtMs,slotTimestamp(draft.date,'17:30'))
      await assert.rejects(adminStore.reschedule('reschedule-full-005',{...draft,time:'08:30',durationMinutes:30},'admin','Conflicting change'),/occupied/)
      assert.equal((await load('reschedule-full-005')).startAtMs,b.startAtMs)
    })
    await t.test('forged creation cannot bypass ownership, time, terms, locks or quota',async()=>{
      const original=await load('instant-first-001')
      const start=slotTimestamp(bookingDates()[3],'20:00')
      const template={...original,startAtMs:start,endAtMs:start+7200000,status:'confirmed',processedBy:null}
      let n=0
      for(const patch of [{status:'pending'},{status:'approved'},{ownerUid:'other'},{ownerEmail:'forged@example.test'},{developmentOnly:true},
        {startAtMs:start-5*86400000,endAtMs:start-5*86400000+7200000},
        {startAtMs:start+7*86400000,endAtMs:start+7*86400000+7200000},
        {startAtMs:slotTimestamp(bookingDates()[3],'05:30'),endAtMs:slotTimestamp(bookingDates()[3],'07:30')},
        {endAtMs:start+45*60000},{snapshot:{...template.snapshot,pricePerKwh:1}},{settingId:'missing'},
        {createdAt:sdk.Timestamp.fromMillis(Date.now()-60000)}]){
        await reset('customer')
        const id='forged-complete-'+(++n), b={...template,createdAt:sdk.serverTimestamp(),updatedAt:sdk.serverTimestamp(),...patch}
        const batch=sdk.writeBatch(userDb)
        batch.set(sdk.doc(userDb,'reservations',id),b)
        batch.set(sdk.doc(userDb,'reservationLimits','customer'),{day:Math.floor((Date.now()+19800000)/86400000),count:1,lastRequestAt:sdk.serverTimestamp(),lastReservationId:id})
        for(let ms=b.startAtMs;ms<b.endAtMs;ms+=1800000){
          const key=lockIdFor(b.resourceId,ms)
          batch.set(sdk.doc(userDb,'reservationLocks',key),{reservationId:id,resourceId:b.resourceId,slotMs:ms})
          batch.set(sdk.doc(userDb,'slotAvailability',key),{resourceId:b.resourceId,slotMs:ms})
        }
        await assertFails(batch.commit())
      }
      const b={...template,createdAt:sdk.serverTimestamp(),updatedAt:sdk.serverTimestamp()}
      await assertFails(sdk.setDoc(sdk.doc(userDb,'reservations','forged-no-locks'),b))
      await assertFails(sdk.setDoc(sdk.doc(userDb,'slotAvailability','forged-public-slot'),{resourceId:b.resourceId,slotMs:start}))
    })
    await t.test('connectors on shared equipment conflict; distinct equipment is independent',async()=>{
      const second=station.chargers[1], third=station.chargers[2]
      await adminStore.saveChargerSetting({...config,chargerId:second.id},'admin')
      await adminStore.saveChargerSetting({...config,chargerId:third.id,equipmentReference:'TEST-UNIT-2'},'admin')
      await reset('customer')
      await create('shared-first-006',{...draft,time:'06:00',durationMinutes:60})
      await reset('customer')
      await assert.rejects(create('shared-second-007',{...draft,time:'06:30',durationMinutes:30},owner,userDb,second.id),/just booked/)
      await assertSucceeds(create('distinct-third-008',{...draft,time:'06:30',durationMinutes:30},owner,userDb,third.id))
    })
    await t.test('development enables unverified email accounts only for isolated test schedules',async()=>{
      const dev={...developmentChargerSetting(station,charger),connectorType:'CCS2 + CHAdeMO + Type 2'}
      await adminStore.saveChargerSetting(dev,'admin')
      await assertFails(sdk.updateDoc(sdk.doc(adminDb,'developmentChargerSettings',settingIdFor(station.id,charger.id)),{connectorType:'x'.repeat(121),revision:2,updatedAt:sdk.serverTimestamp()}))
      await adminStore.setDevelopmentMode(true)
      const user=identity('email-tester',false), db=context('email-tester',false,false), devStore=createReservationStore(db,sdk)
      await assertSucceeds(create('development-booking',{...draft,time:'08:30',durationMinutes:30},user,db))
      const b=(await sdk.getDoc(sdk.doc(db,'reservations','development-booking'))).data()
      assert.equal(b.developmentOnly,true); assert.ok(b.resourceId.startsWith('dev:'))
      assert.equal(b.snapshot.connectorType,'CCS2 + CHAdeMO + Type 2')
      await assertSucceeds(create('development-long-booking',{...draft,time:'09:30',durationMinutes:120},identity('email-tester-two',false),context('email-tester-two',false,false)))
      assert.equal((await sdk.getDoc(sdk.doc(adminDb,'chargerSettings',settingIdFor(station.id,charger.id)))).data().equipmentVerified,true)
      await assertFails(createReservationStore(db,sdk).setDevelopmentMode(false))
      await raw(db=>sdk.setDoc(sdk.doc(db,'adminRoles','email-tester'),{active:true}))
      await assertFails(createReservationStore(context('email-tester',true,false),sdk).saveChargerSetting(config,'email-tester',1))
      await adminStore.setDevelopmentMode(false)
      await assert.rejects(create('unverified-real-booking',{...draft,time:'08:00',durationMinutes:30},user,db),/Verify your email/)
      await assertSucceeds(devStore.processRequest('development-booking','cancelled','email-tester'))
    })
    await t.test('stale displayed prices and development mode require review before saving',async()=>{
      const id=settingIdFor(station.id,charger.id)
      const current=(await sdk.getDoc(sdk.doc(userDb,'chargerSettings',id))).data()
      await reset('customer')
      const selection={...draft,time:'21:00',durationMinutes:30}
      await assert.rejects(store.createRequest(owner,station.id,charger.id,selection,'stale-price-booking',{...current,pricePerKwh:1}),/details or booking mode changed/)
      assert.equal((await sdk.getDoc(sdk.doc(userDb,'reservations','stale-price-booking'))).exists(),false)
      await adminStore.setDevelopmentMode(true)
      await assert.rejects(store.createRequest(owner,station.id,charger.id,selection,'stale-mode-booking',current),/details or booking mode changed/)
      assert.equal((await sdk.getDoc(sdk.doc(userDb,'reservations','stale-mode-booking'))).exists(),false)
      await adminStore.setDevelopmentMode(false)
      await assertSucceeds(store.createRequest(owner,station.id,charger.id,selection,'current-terms-booking',current))
    })
    await t.test('legacy pending records remain readable and can be processed explicitly by admins',async()=>{
      const initial=await load('instant-first-001')
      await raw(db=>sdk.setDoc(sdk.doc(db,'reservations','legacy-pending'),{...initial,schemaVersion:1,developmentOnly:false,status:'pending',startAtMs:slotTimestamp(draft.date,'15:00'),endAtMs:slotTimestamp(draft.date,'15:30')}))
      await assertSucceeds(adminStore.processRequest('legacy-pending','approved','admin'))
      assert.equal((await load('legacy-pending')).status,'approved')
    })
    await t.test('disabled equipment and revoked admins are rejected without altering source records',async()=>{
      await adminStore.saveChargerSetting({...config,bookingEnabled:false},'admin',1)
      await reset('customer')
      await assert.rejects(create('disabled-booking-009'),/not enabled/)
      await raw(db=>sdk.setDoc(sdk.doc(db,'adminRoles','admin'),{active:false}))
      await assertFails(adminStore.saveChargerSetting(config,'admin',2))
      const source=(await sdk.getDoc(sdk.doc(userDb,'stations',station.id))).data()
      assert.deepEqual(source.sources,model.sources)
    })
  } finally {await env.cleanup()}
})
