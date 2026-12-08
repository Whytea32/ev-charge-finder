import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { FieldPath, FieldValue, getFirestore } from 'firebase-admin/firestore'
import { normalizeStationDataset } from '../src/data/stationModel.js'
import { toStationView } from '../src/data/stationAdapter.js'
import { developmentChargerSetting, lockIdFor, settingIdFor, shouldRefreshGeneratedConnector } from '../src/utils/cloudBookings.js'
import { MAX_SETTING_RECORDS, readPagedDocuments } from '../src/data/catalogPaging.js'

const projectId=process.argv.includes('--emulator')?'demo-voltgrid':'voltgrid-82e86'
if(projectId==='demo-voltgrid'&&!/^(127\.0\.0\.1|localhost):8080$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw new Error('Development seeding requires the localhost emulator when --emulator is selected.')
if(projectId==='voltgrid-82e86'&&process.env.FIRESTORE_EMULATOR_HOST)throw new Error('Cloud setup cannot use an emulator override.')
const app=initializeApp({projectId,...(projectId==='voltgrid-82e86'?{credential:applicationDefault()}:{})})
const db=getFirestore(app)
const allDocs=(query,maxRecords)=>readPagedDocuments(async(cursor,size)=>{
  let page=query.orderBy(FieldPath.documentId()).limit(size)
  if(cursor)page=page.startAfter(cursor)
  return (await page.get()).docs
},maxRecords?{maxRecords}:{})
try {
  const source=await allDocs(db.collection('stations').where('publicationStatus','==','published'))
  const normalized=normalizeStationDataset(source.map(d=>d.data()))
  if(!source.length||normalized.issues.length||normalized.stations.some(s=>s.isDemoData))throw new Error('Invalid published source catalogue')
  const existing=await allDocs(db.collection('developmentChargerSettings'),MAX_SETTING_RECORDS)
  const known=new Set(existing.map(d=>d.id))
  const records=normalized.stations.map(toStationView).flatMap(station=>station.chargers.map(charger=>({id:settingIdFor(station.id,charger.id),...developmentChargerSetting(station,charger)})))
  if(records.length>MAX_SETTING_RECORDS)throw new Error('Development schedules exceed the supported read budget')
  const missing=records.filter(r=>!known.has(r.id))
  const byId=new Map(existing.map(d=>[d.id,d.data()]))
  const connectorUpdates=records.filter(r=>shouldRefreshGeneratedConnector(byId.get(r.id),r))
  const locks=await db.collection('reservationLocks').where('slotMs','>=',Date.now()).limit(5001).get()
  if(locks.size>5000)throw new Error('Legacy availability backfill needs a paginated migration')
  if(process.argv.includes('--apply')){
    for(let i=0;i<missing.length;i+=200){
      const batch=db.batch()
      for(const {id,...data} of missing.slice(i,i+200))batch.create(db.collection('developmentChargerSettings').doc(id),{...data,schemaVersion:1,revision:1,updatedAt:FieldValue.serverTimestamp()})
      await batch.commit()
    }
    for(const {id,...replacement} of connectorUpdates)await db.runTransaction(async tx=>{
      const ref=db.collection('developmentChargerSettings').doc(id), current=await tx.get(ref)
      if(current.exists&&shouldRefreshGeneratedConnector(current.data(),replacement))tx.update(ref,{connectorType:replacement.connectorType,revision:2,updatedAt:FieldValue.serverTimestamp()})
    })
    for(const candidate of locks.docs)await db.runTransaction(async tx=>{
      const lock=await tx.get(candidate.ref)
      if(!lock.exists)return
      const data=lock.data()
      const booking=await tx.get(db.collection('reservations').doc(data.reservationId))
      const publicRef=db.collection('slotAvailability').doc(candidate.id)
      const publicSlot=await tx.get(publicRef)
      const b=booking.data()
      if(!publicSlot.exists&&b&&['approved','confirmed'].includes(b.status)&&data.slotMs>=b.startAtMs&&data.slotMs<b.endAtMs&&candidate.id===lockIdFor(data.resourceId,data.slotMs))tx.create(publicRef,{resourceId:data.resourceId,slotMs:data.slotMs})
    })
    await db.collection('bookingConfig').doc('public').set({schemaVersion:1,developmentMode:true,updatedAt:FieldValue.serverTimestamp()})
  }
  console.log(JSON.stringify({project:projectId,applied:process.argv.includes('--apply'),stations:source.length,testSchedules:records.length,newSchedules:missing.length,existingSchedulesPreserved:existing.length,generatedConnectorLabelsRefreshed:connectorUpdates.length,normalChargerSettings:'preserved',legacyFutureLocksReviewed:locks.size,developmentMode:process.argv.includes('--apply')?'enabled':'dry-run'}))
}catch{console.error('Development booking setup failed. No credentials are included. Review the catalogue, permissions and emulator selection. Existing real charger settings and reservations were not reset.');process.exitCode=1}
finally{await db.terminate()}
