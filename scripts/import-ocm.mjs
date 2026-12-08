import { mkdir, writeFile, readFile, rename } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { MAHARASHTRA_BOUNDS, REGIONS } from '../src/data/coverage.js'
import { MAX_CATALOG_RECORDS, readPagedDocuments } from '../src/data/catalogPaging.js'
import { prepareImport } from './lib/ocm.js'
import { prepareBeeImport } from './lib/bee.js'
import { compactSnapshot } from './lib/snapshot.js'
import { findDuplicateCandidates, planPublication } from './lib/statewideImport.js'

try { process.loadEnvFile('.env.local') } catch { /* environment variables supported */ }
const publish=process.argv.includes('--publish')
const cached=process.argv.includes('--cached')
const project=process.env.GOOGLE_CLOUD_PROJECT
const cachePath='.local/imports/ocm-maharashtra-raw.json'
let phase='source retrieval', db, app
try {
  if(publish&&project!=='voltgrid-82e86')throw new Error('Wrong project')
  if(process.env.FIRESTORE_EMULATOR_HOST)throw new Error('Cloud importer cannot target an emulator')
  await mkdir('.local/imports',{recursive:true})
  let source
  if(cached){
    source=JSON.parse(await readFile(cachePath,'utf8'))
    const age=Date.now()-Date.parse(source.fetchedAt)
    if(!source.complete||!Number.isFinite(age)||age<0||age>86400000||JSON.stringify(source.queryBounds)!==JSON.stringify(MAHARASHTRA_BOUNDS)||!Array.isArray(source.records))throw new Error('Incomplete, stale or wrong-area OCM cache')
  }else{
    if(!process.env.OCM_API_KEY)throw new Error('OCM_API_KEY is required locally')
    const records=[];let cursor=0,complete=false
    for(let page=0;page<40;page++){
      const b=MAHARASHTRA_BOUNDS
      const params=new URLSearchParams({output:'json',countrycode:'IN',boundingbox:'('+b.north+','+b.west+'),('+b.south+','+b.east+')',maxresults:'500',compact:'false',verbose:'false',opendata:'true',sortby:'id_asc',greaterthanid:String(cursor),client:'EVChargeFinder'})
      const response=await fetch('https://api.openchargemap.io/v3/poi/?'+params,{headers:{'X-API-Key':process.env.OCM_API_KEY,'User-Agent':'EVChargeFinder/1.0 (+https://ev-charge-finder-flame.vercel.app/)'},signal:AbortSignal.timeout(45000)})
      if(!response.ok)throw new Error('OCM request failed')
      const batch=await response.json()
      if(!Array.isArray(batch)||batch.length>500||batch.some(r=>!Number.isSafeInteger(r.ID)||r.ID<=cursor))throw new Error('OCM returned invalid pagination')
      records.push(...batch)
      if(batch.length<500){complete=true;break}
      cursor=Math.max(...batch.map(r=>r.ID))
      await new Promise(resolve=>setTimeout(resolve,1100))
    }
    if(!complete)throw new Error('OCM pagination incomplete')
    source={fetchedAt:new Date().toISOString(),queryBounds:MAHARASHTRA_BOUNDS,complete,records}
    await writeFile(cachePath,JSON.stringify(source))
  }
  phase='source validation'
  const importedAt=new Date().toISOString()
  const ocm=prepareImport(source.records,source.fetchedAt)
  const dataset=JSON.parse(await readFile('scripts/data/bee-maharashtra.json','utf8'))
  const bee=prepareBeeImport(dataset,importedAt)
  const stations=[...ocm.stations,...bee.stations], rejected=[...ocm.rejected,...bee.rejected]
  if(!stations.length||stations.length>MAX_CATALOG_RECORDS||!stations.some(s=>s.regionId==='pune')||!stations.some(s=>s.regionId==='nagpur'))throw new Error('Statewide source input incomplete')
  // Read-only preview preserves previous published records absent from this import.
  const previousSnapshot=JSON.parse(await readFile('src/data/publishedStations.json','utf8'))
  const preview=planPublication(stations,previousSnapshot.stations)
  const duplicateCandidates=findDuplicateCandidates(preview.stations)
  const summary={importedAt,received:source.records.length,beeRows:dataset.rows.length,accepted:stations.length,rejected:rejected.length,
    regions:Object.fromEntries(REGIONS.map(r=>[r.id,preview.stations.filter(s=>s.regionId===r.id).length]))}
  await writeFile('.local/imports/ocm-review.json',JSON.stringify({...summary,stations:preview.stations,rejected,duplicateCandidates,retainedIds:preview.retainedIds},null,2))
  if(publish){
    phase='authenticated publication'
    const {initializeApp,applicationDefault,deleteApp}=await import('firebase-admin/app')
    const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
    app=initializeApp({credential:applicationDefault(),projectId:project})
    db=getFirestore(app)
    const old=await readPagedDocuments(async(cursor,size)=>{
      let q=db.collection('stations').where('publicationStatus','==','published').orderBy(FieldPath.documentId()).limit(size)
      if(cursor)q=q.startAfter(cursor)
      return (await q.get()).docs
    })
    const plan=planPublication(stations,old.map(d=>d.data()))
    const runRef=db.collection('importRuns').doc(randomUUID())
    await runRef.set({...summary,status:'started',scope:'Maharashtra',sources:['Open Charge Map','Bureau of Energy Efficiency (India)']})
    try{
      for(let i=0;i<plan.upserts.length;i+=400){
        const batch=db.batch()
        for(const {station,contentHash} of plan.upserts.slice(i,i+400))batch.set(db.collection('stations').doc(station.id),{...station,contentHash})
        await batch.commit()
      }
      await runRef.set({status:'completed',writes:plan.upserts.length,totalPublished:plan.stations.length,retainedIds:plan.retainedIds,rejectedCount:rejected.length,duplicateCandidateCount:duplicateCandidates.length,rejectedSample:rejected.slice(0,100)},{merge:true})
    }catch{
      await runRef.set({status:'incomplete',retryRequired:true},{merge:true}).catch(()=>{})
      throw new Error('Publication incomplete; retry required')
    }
    const snapshot={schemaVersion:1,generatedAt:importedAt,stations:plan.stations.map(compactSnapshot)}
    await writeFile('src/data/publishedStations.json.tmp',JSON.stringify(snapshot,null,2)+'\n')
    await rename('src/data/publishedStations.json.tmp','src/data/publishedStations.json')
    console.log(JSON.stringify({...summary,writes:plan.upserts.length,totalPublished:plan.stations.length,retained:plan.retainedIds.length,project,published:true}))
    await deleteApp(app);app=null;db=null
  }else console.log(JSON.stringify({...summary,totalPublished:preview.stations.length,retained:preview.retainedIds.length,published:false,review:'.local/imports/ocm-review.json',next:'Review, then run npm run stations:import -- --cached --publish'}))
}catch{
  console.error('Statewide import failed during '+phase+'. Review source completeness, local configuration and permissions. Credentials are omitted. No missing station is automatically deleted.')
  process.exitCode=1
}finally{
  if(db)await db.terminate().catch(()=>{})
  if(app){const {deleteApp}=await import('firebase-admin/app');await deleteApp(app).catch(()=>{})}
}
