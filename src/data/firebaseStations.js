import * as lite from 'firebase/firestore/lite'
import { getFirebaseApp, usingEmulators } from './firebaseClient.js'
import { MAX_SETTING_RECORDS, readPagedDocuments } from './catalogPaging.js'

let database
export function getDatabase() {
  if(database)return database
  database=lite.getFirestore(getFirebaseApp())
  if(usingEmulators)lite.connectFirestoreEmulator(database,'127.0.0.1',8080)
  return database
}

export function createCatalogReader(db,api=lite) {
  const {collection,doc,documentId,getDoc,getDocs,limit,orderBy,query,startAfter,where}=api
  const read=(name,filters=[],maxRecords=10000)=>readPagedDocuments(async(cursor,size)=>{
    const constraints=[...filters,orderBy(documentId()),limit(size)]
    if(cursor)constraints.push(startAfter(cursor))
    return (await getDocs(query(collection(db,name),...constraints))).docs
  },{maxRecords})
  async function settings(stationId=null,expectedMode=null) {
    const config=await getDoc(doc(db,'bookingConfig','public'))
    const developmentMode=config.exists()&&config.data().developmentMode===true
    if(expectedMode!==null&&expectedMode!==developmentMode){
      const error=new Error('Booking mode changed. Refresh charger information.')
      error.code='booking-mode-changed';throw error
    }
    // Global discovery reads normal overrides only. Development schedules are
    // fetched for a selected station, never the entire statewide collection.
    const names=stationId&&developmentMode?['chargerSettings','developmentChargerSettings']:['chargerSettings']
    const filters=stationId?[where('stationId','==',stationId)]:[]
    const results=await Promise.all(names.map(name=>read(name,filters,MAX_SETTING_RECORDS)))
    return {settings:results.flatMap(docs=>docs.map(d=>({...d.data(),id:d.id}))),developmentMode}
  }
  return {
    settings,
    async stations() {
      const documents=await read('stations',[where('publicationStatus','==','published')])
      return documents.map(d=>{const data=d.data();if(d.id!==data.id)throw new Error('Station identity mismatch');return data})
    },
  }
}
export const fetchChargerSettings=()=>createCatalogReader(getDatabase()).settings()
export const fetchStationChargerSettings=(stationId,mode)=>createCatalogReader(getDatabase()).settings(stationId,mode)
export const fetchPublishedStations=()=>createCatalogReader(getDatabase()).stations()
