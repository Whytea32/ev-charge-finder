import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { useAccount } from '../hooks/useAccount.jsx'
import { useBookingClock } from '../hooks/useBookingClock.js'
import { useSlotAvailability } from '../hooks/useSlotAvailability.js'
import { AccountGate } from './Account.jsx'
import { BOOKING_DURATIONS, bookingDates, formatBookingDate, validBookingRange, slotTimestamp } from '../utils/bookingTime.js'
import { canBookCharger, DEVELOPMENT_NOTICE, REQUEST_NOTICE, reservationRange, reservationSlots } from '../utils/cloudBookings.js'
import { bookingError } from '../data/reservationStore.js'
import { getDetailPath } from '../utils/chargers.js'
import './Booking.css'
import './CloudBooking.css'

function RequestForm({ station, charger }) {
  const account = useAccount()
  const catalog=useStationCatalog()
  const now = useBookingClock()
  const dates = bookingDates(now)
  const [date, setDate] = useState(dates[0])
  const [time, setTime] = useState('')
  const [durationMinutes, setDuration] = useState(60)
  const [requestId] = useState(() => crypto.randomUUID())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const feedback = useRef(null)
  const availability=useSlotAvailability(charger.adminSetting.resourceId,date)
  useEffect(() => { if (error || saved) feedback.current?.focus() }, [error, saved])
  const times = Array.from({ length: 32 }, (_, i) => {
    const minutes = 360 + i * 30
    const label = `${String(Math.floor(minutes / 60)).padStart(2,'0')}:${String(minutes % 60).padStart(2,'0')}`
    const start = slotTimestamp(date,label)
    const range={startAtMs:start,endAtMs:start+durationMinutes*60000}
    const inHours=start>now&&validBookingRange(range.startAtMs,range.endAtMs)
    const occupied=inHours&&reservationSlots(range).some(slot=>availability.busy.includes(slot))
    return { label, valid: inHours&&!occupied,occupied }
  })
  async function submit(event) {
    event.preventDefault()
    if (pending||!availability.ready) return
    setError(''); setPending(true)
    try {
      reservationRange({date,time,durationMinutes})
      const { getReservationStore } = await import('../data/reservationClient.js')
      const expected=Object.fromEntries(['resourceId','developmentOnly','ratedPowerKw','connectorType','pricePerKwh'].map(key=>[key,charger.adminSetting[key]]))
      const id = await getReservationStore().createRequest(account.user, station.id, charger.id, {date,time,durationMinutes}, requestId,expected)
      setSaved(id)
    } catch (failure) { setError(bookingError(failure));await availability.refresh() } finally { setPending(false) }
  }
  if (saved) return <section className="cloud-card" ref={feedback} tabIndex={-1}><h2 role="status">Booking confirmed in app</h2><p>{charger.adminSetting.developmentOnly?'Your development test slot is confirmed. No physical charger is reserved.':'Your available slot is confirmed immediately in this app. Confirm physical equipment access with the operator.'} No payment has been collected.</p><p>Booking reference: {saved}</p><Link className="btn btn-primary" to="/bookings">View My Bookings</Link></section>
  return <form className="cloud-card booking-form" onSubmit={submit} aria-busy={pending}>
    <h2>Choose an available slot</h2><p>Booking hours: 06:00–22:00 IST. Select today or one of the next six calendar days. Booking confirms immediately when the slot is still available.</p>
    {availability.error&&<p className="booking-error" role="alert">{availability.error}</p>}<div className="cloud-toolbar"><p role="status">{availability.ready?`${times.filter(s=>s.valid).length} available starts for this duration.`:'Checking slot availability…'}</p><button className="btn btn-secondary" type="button" onClick={availability.refresh} disabled={pending}>Refresh availability</button></div>
    {error && <p className="booking-error" role="alert" tabIndex={-1} ref={feedback}>{error}</p>}
    {error&&<button className="text-button" type="button" disabled={pending} onClick={catalog.refresh}>Refresh charger information</button>}
    <fieldset className="booking-inputs" disabled={pending}><legend className="visually-hidden">Request date, duration and start time</legend>
      <label>Date (IST)<select value={date} onChange={(e)=>{setDate(e.target.value);setTime('')}}>{!dates.includes(date)&&<option value={date}>Choose a current date</option>}{dates.map(day=><option key={day} value={day}>{formatBookingDate(day)}</option>)}</select></label>
      <label>Duration<select value={durationMinutes} onChange={(e)=>{setDuration(Number(e.target.value));setTime('')}}>{BOOKING_DURATIONS.map(minutes=><option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></label>
      <label>Start time (IST)<select required value={time} disabled={!availability.ready} onChange={(e)=>setTime(e.target.value)}><option value="">Choose a start time</option>{times.map(slot=><option key={slot.label} value={slot.label} disabled={!slot.valid}>{slot.label}{slot.occupied?' — booked':!slot.valid?' — past or outside booking hours':''}</option>)}</select></label>
    </fieldset>
    <p className="booking-help">Double bookings are prevented across accounts. {charger.adminSetting.developmentOnly?'Development limit: one booking per two seconds, up to 200 per IST day.':'One booking per minute; up to 20 per IST day.'} Availability refreshes while this page is active and is checked again when you book.</p>
    <button className="btn btn-primary" type="submit" disabled={pending || !availability.ready || !times.find(s=>s.label===time)?.valid || !dates.includes(date)}>{pending?'Confirming slot…':'Confirm booking'}</button>
  </form>
}

export default function RequestSlot() {
  const catalog = useStationCatalog()
  const account = useAccount()
  const [params] = useSearchParams()
  const station = catalog.stations.find(s=>s.id===params.get('station'))
  const charger = station?.chargers.find(c=>c.id===params.get('charger'))
  const scoped=catalog.stationSettings?.[station?.id]
  const {ensureStationSettings,settingsGeneration,developmentMode}=catalog
  const stationId=station?.id
  const needsSettings=Boolean(catalog.ensureStationSettings&&station&&!station.isDemoData&&!station.archived)
  useEffect(()=>{if(needsSettings)ensureStationSettings(stationId)},[needsSettings,stationId,ensureStationSettings,settingsGeneration,developmentMode])
  const waitingForSettings=needsSettings&&scoped?.status!=='ready'
  const enabled = canBookCharger(charger) && !station?.isDemoData && !station?.archived
  return <section className="container page cloud-page"><Link className="back-link" to={station?getDetailPath(station.id):'/#stations'}>Back to station discovery</Link><h1>Book a charging slot</h1><p className="cloud-notice">{REQUEST_NOTICE}</p>{charger?.adminSetting?.developmentOnly&&<p className="development-notice">{DEVELOPMENT_NOTICE}</p>}
    {catalog.status==='loading'?<p role="status">Refreshing charger configuration…</p>:waitingForSettings?<div className="cloud-card"><p role="status">{scoped?.status==='error'?scoped.error:'Loading this charger booking schedule...'}</p>{scoped?.status==='error'&&<button type="button" className="btn btn-secondary" onClick={()=>catalog.ensureStationSettings(station.id,{force:true})}>Retry charger settings</button>}</div>:!enabled?<div className="cloud-card"><h2>Booking is not enabled for this charger</h2><p>This schedule may be disabled or development mode may be off. Refresh charger data or choose another schedule.</p><button className="btn btn-secondary" type="button" onClick={catalog.refresh}>Refresh charger data</button></div>:<><div className="cloud-trip"><h2>{station.name}</h2><p>{station.address}</p><p>{charger.adminSetting.developmentOnly?'Development schedule':'Equipment reference'}: {charger.adminSetting.equipmentReference} · {charger.connectorType} · {charger.ratedPowerKw ?? 'Unlisted'} kW</p></div><AccountGate>{account.user&&!account.user.emailVerified&&!charger.adminSetting.developmentOnly?<div className="cloud-card"><h2>Verify your email to book</h2><Link to="/account">Open account verification</Link></div>:<RequestForm key={`${account.user?.uid}:${station.id}:${charger.id}:${charger.adminSetting.resourceId}:${charger.adminSetting.revision}`} station={station} charger={charger}/>}</AccountGate></>}
  </section>
}
