import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getStations, getKnownStations, setPublishedStations, setChargerSettings, snapshotGeneratedAt } from '../data/stationRepository.js'

const Catalog=createContext(null)
const cloudError=error=>error?.code==='resource-exhausted'?'Cloud data limit reached. Saved stations remain available; online booking is temporarily unavailable. Try again later.':'Could not refresh cloud data. Showing saved stations; booking needs a working cloud connection.'
export function StationCatalogProvider({children}) {
  const [state,setState]=useState(()=>({stations:getStations(),knownStations:getKnownStations(),developmentMode:false,status:'loading',sourceStatus:'snapshot',error:'',updatedAt:snapshotGeneratedAt,stationSettings:{},settingsGeneration:0}))
  const control=useRef({generation:0,globalWork:null,available:false,mode:false,settings:new Map(),scopes:new Map(),ready:new Set()})
  const mounted=useRef(true)
  const refresh=useCallback((options={})=>{
    const c=control.current
    if(c.globalWork)return c.globalWork
    const sources=options?.sources===true
    const generation=++c.generation
    c.available=false;c.scopes.clear();c.ready.clear()
    setState(s=>({...s,status:'loading',error:'',stationSettings:{},settingsGeneration:generation}))
    const work=(async()=>{
      try{
        const api=await import('../data/firebaseStations.js')
        let timer
        const [records,settings]=await Promise.race([
          Promise.all([sources?api.fetchPublishedStations():null,api.fetchChargerSettings()]),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Connection timed out')),45000)}),
        ]).finally(()=>clearTimeout(timer))
        if(!mounted.current||generation!==c.generation)return
        if(records){if(!records.length&&getStations().length)throw new Error('Cloud catalogue is empty');setPublishedStations(records)}
        c.mode=settings.developmentMode;c.available=true
        c.settings=new Map(settings.settings.map(s=>[s.id,s]))
        const stations=setChargerSettings([...c.settings.values()],c.mode)
        setState(s=>({...s,stations,knownStations:getKnownStations(),developmentMode:c.mode,status:'cloud',sourceStatus:sources?'cloud':s.sourceStatus,error:'',updatedAt:sources?new Date().toISOString():s.updatedAt}))
      }catch(error){
        if(!mounted.current||generation!==c.generation)return
        c.mode=false;c.settings.clear()
        const stations=setChargerSettings([],false)
        setState(s=>({...s,stations,knownStations:getKnownStations(),developmentMode:false,status:'snapshot',error:cloudError(error)}))
      }
    })()
    c.globalWork=work
    work.finally(()=>{if(c.globalWork===work)c.globalWork=null})
    return work
  },[])
  const ensureStationSettings=useCallback(async(stationId,{force=false}={})=>{
    if(!stationId)return
    const c=control.current
    if(c.globalWork)await c.globalWork
    if(!mounted.current)return
    if(!c.available&&force)await refresh()
    else if(!c.available&&c.generation===0)await refresh()
    if(c.ready.has(stationId)&&!force)return
    if(c.scopes.has(stationId))return c.scopes.get(stationId)
    const generation=c.generation
    setState(s=>({...s,stationSettings:{...s.stationSettings,[stationId]:{status:'loading',error:''}}}))
    const work=(async()=>{
      try{
        if(!c.available)throw new Error('Cloud connection unavailable')
        const {fetchStationChargerSettings}=await import('../data/firebaseStations.js')
        let timer
        const result=await Promise.race([fetchStationChargerSettings(stationId,c.mode),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Connection timed out')),45000)})]).finally(()=>clearTimeout(timer))
        if(!mounted.current||generation!==c.generation)return
        for(const [id,record]of c.settings)if(record.stationId===stationId)c.settings.delete(id)
        for(const record of result.settings)c.settings.set(record.id,record)
        c.ready.add(stationId)
        const stations=setChargerSettings([...c.settings.values()],c.mode)
        setState(s=>({...s,stations,knownStations:getKnownStations(),stationSettings:{...s.stationSettings,[stationId]:{status:'ready',error:''}}}))
      }catch(error){
        if(!mounted.current||generation!==c.generation)return
        c.ready.delete(stationId)
        if(error?.code==='booking-mode-changed')c.available=false
        setState(s=>({...s,stationSettings:{...s.stationSettings,[stationId]:{status:'error',error:error?.code==='booking-mode-changed'?'Booking mode changed. Refresh station data and retry.':cloudError(error)}}}))
      }
    })()
    c.scopes.set(stationId,work)
    work.finally(()=>{if(c.scopes.get(stationId)===work)c.scopes.delete(stationId)})
    return work
  },[refresh])
  useEffect(()=>{
    const c=control.current
    mounted.current=true
    let active=true
    queueMicrotask(()=>{if(active)refresh()})
    return()=>{active=false;mounted.current=false;c.generation++;c.globalWork=null;c.scopes.clear()}
  },[refresh])
  const value=useMemo(()=>({...state,refresh,refreshSources:()=>refresh({sources:true}),ensureStationSettings}),[state,refresh,ensureStationSettings])
  return <Catalog.Provider value={value}>{children}</Catalog.Provider>
}
// oxlint-disable-next-line react/only-export-components
export function useStationCatalog() {
  return useContext(Catalog)??{stations:getStations(),knownStations:getKnownStations(),developmentMode:false,status:'snapshot',sourceStatus:'snapshot',stationSettings:{},error:'',updatedAt:snapshotGeneratedAt,refresh(){}}
}
