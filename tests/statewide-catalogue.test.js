import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from './fixtures/station-v1.json' with { type:'json' }
import { normalizeStation } from '../src/data/stationModel.js'
import { isMaharashtraState, regionForLocation } from '../src/data/coverage.js'
import { readPagedDocuments } from '../src/data/catalogPaging.js'
import { planPublication, findDuplicateCandidates } from '../scripts/lib/statewideImport.js'

test('discovery keeps legacy metro windows and expands to Maharashtra city windows and highways',()=>{
  for(const [lat,lng,id] of [[19.076,72.8777,'mumbai'],[19.033,73.0297,'navi-mumbai'],[18.52,73.85,'pune'],[21.1458,79.0882,'nagpur'],[19.9975,73.7898,'nashik'],[17.68,74.01,'maharashtra']])assert.equal(regionForLocation({lat,lng}).id,id)
  for(const location of [{lat:12.97,lng:77.59},{lat:NaN,lng:76},{lat:'19',lng:76}])assert.equal(regionForLocation(location),null)
  for(const label of ['Maharashtra ','MH','Mahrashtra','Maharshtra'])assert.equal(isMaharashtraState(label),true)
  for(const label of ['Gujarat','India','',null])assert.equal(isMaharashtraState(label),false)
})

test('paging reads beyond 500 stations and 1000 settings without duplicates, including exact page boundaries',async()=>{
  for(const length of [0,500,501,1500,1501]){
    const records=Array.from({length},(_,i)=>({id:'test:'+String(i).padStart(5,'0')}))
    let calls=0
    const result=await readPagedDocuments(async(cursor,size)=>{calls++;const start=cursor?records.indexOf(cursor)+1:0;return records.slice(start,start+size)})
    assert.deepEqual(result,records)
    assert.equal(calls,Math.floor(length/500)+1)
  }
})

test('paging fails safely on a repeated cursor, incomplete page, network failure or total budget overflow',async()=>{
  await assert.rejects(readPagedDocuments(async()=>[{id:'repeat'}],{pageSize:1,maxRecords:10}),/Duplicate/)
  await assert.rejects(readPagedDocuments(async()=>null),/Invalid catalogue page/)
  await assert.rejects(readPagedDocuments(async()=>{throw new Error('offline')}),/offline/)
  let n=0
  await assert.rejects(readPagedDocuments(async()=>[{id:String(++n)}],{pageSize:1,maxRecords:2}),/read budget/)
})

test('statewide publication retains absent IDs, preserves unchanged provenance and is idempotent',()=>{
  const original=normalizeStation(fixture)
  const added={...original,id:'test:statewide-new'}
  const absent={...original,id:'test:previous-unlisted'}
  const refreshed={...original,sources:original.sources.map(s=>({...s,importedAt:'2026-11-16T00:00:00.000Z'}))}
  const plan=planPublication([refreshed,added],[original,absent])
  assert.deepEqual(plan.retainedIds,[absent.id])
  assert.equal(plan.upserts.length,1)
  assert.equal(plan.upserts[0].station.id,added.id)
  assert.deepEqual(plan.stations.find(s=>s.id===original.id).sources,original.sources)
  assert.equal(planPublication([refreshed,added],plan.stations).upserts.length,0)
  assert.throws(()=>planPublication([original,original],[]),/Invalid catalogue/)
  assert.throws(()=>planPublication([{...original,connectionGroups:[],evses:[]}],[original]),/charger identity/)
  const candidates=findDuplicateCandidates([original,added])
  assert.equal(candidates.length,1)
  assert.equal(plan.stations.length,3) // Proximity never silently merges records.
})
