import { useCallback, useEffect, useRef, useState } from 'react'
import { bookingError } from '../data/reservationStore.js'

export function useSlotAvailability(resourceId,date) {
  const key=`${resourceId}:${date}`
  const counter=useRef({value:0,loadingKey:null})
  const [state,setState]=useState({key:'',busy:[],loading:false,error:''})
  const refresh=useCallback(async()=>{
    if(!resourceId||!date)return
    if(counter.current.loadingKey===key)return
    counter.current.loadingKey=key
    const version=++counter.current.value
    setState(s=>({key,busy:s.key===key?s.busy:[],loading:true,error:''}))
    try{
      const {getReservationStore}=await import('../data/reservationClient.js')
      const busy=await getReservationStore().availability(resourceId,date)
      if(version===counter.current.value)setState({key,busy,loading:false,error:''})
    }catch(error){if(version===counter.current.value)setState(s=>({...s,loading:false,error:bookingError(error)}))}
    finally{if(version===counter.current.value)counter.current.loadingKey=null}
  },[resourceId,date,key])
  useEffect(()=>{
    let alive=true
    const version=counter.current
    queueMicrotask(()=>{if(alive)refresh()})
    const update=()=>{if(!document.hidden)refresh()}
    const timer=setInterval(update,30000)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    return()=>{alive=false;version.value++;version.loadingKey=null;clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)}
  },[refresh])
  return {busy:state.key===key?state.busy:[],ready:state.key===key&&!state.loading&&!state.error,error:state.key===key?state.error:'',refresh}
}
