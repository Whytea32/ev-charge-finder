import { createHash } from 'node:crypto'
import { normalizeStationDataset } from '../../src/data/stationModel.js'
import { MAX_CATALOG_RECORDS } from '../../src/data/catalogPaging.js'
import { getDistanceKm } from '../../src/utils/distance.js'

export function stationContentHash(station) {
  const content = { ...station, sources: station.sources.map(({ importedAt: _time, ...source }) => source) }
  return createHash('sha256').update(JSON.stringify(content)).digest('hex')
}

export function planPublication(incoming, previous) {
  const next = normalizeStationDataset(incoming), old = normalizeStationDataset(previous)
  if (!next.stations.length || next.issues.length || old.issues.length || [...next.stations,...old.stations].some(s=>s.isDemoData||s.publicationStatus!=='published')) throw new Error('Invalid catalogue for publication')
  const byId = new Map(old.stations.map(s=>[s.id,s])), upserts=[]
  const incomingIds = new Set(next.stations.map(s=>s.id))
  for (const station of next.stations) {
    const existing = byId.get(station.id), contentHash=stationContentHash(station)
    if(existing && (existing.connectionGroups.some(g=>!station.connectionGroups.some(n=>n.id===g.id)) || existing.evses.some(unit=>!station.evses.some(n=>n.id===unit.id&&unit.connectors.every(c=>n.connectors.some(v=>v.id===c.id)))))) throw new Error('Import would remove an existing charger identity; review the source change before publication')
    if(existing && stationContentHash(existing)===contentHash) continue
    byId.set(station.id,station)
    upserts.push({station,contentHash})
  }
  if(byId.size>MAX_CATALOG_RECORDS)throw new Error('State catalogue requires a larger reviewed read budget')
  return {stations:[...byId.values()].sort((a,b)=>a.id.localeCompare(b.id)),upserts,
    retainedIds:old.stations.filter(s=>!incomingIds.has(s.id)).map(s=>s.id)}
}

// Nearby records are review candidates, never proof of a shared station.
export function findDuplicateCandidates(stations) {
  const cells=new Map(), candidates=[]
  for(const station of stations){
    const {lat,lng}=station.location, x=Math.floor(lat/0.001),y=Math.floor(lng/0.001)
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const other of cells.get((x+dx)+':'+(y+dy))||[]){
      const km=getDistanceKm(station.location,other.location)
      if(km<=0.075)candidates.push({ids:[other.id,station.id],distanceMeters:Math.round(km*1000),review:'Proximity only. No automatic merge.'})
    }
    const key=x+':'+y
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(station)
  }
  return candidates
}
