import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccount } from '../hooks/useAccount.jsx'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { useReservations } from '../hooks/useReservations.js'
import { useBookingClock } from '../hooks/useBookingClock.js'
import { AccountGate } from './Account.jsx'
import ReservationCard from '../components/ReservationCard.jsx'
import { bookingError } from '../data/reservationStore.js'
import { canCancelReservation, CONNECTORS, REQUEST_NOTICE, RESERVATION_STATUSES } from '../utils/cloudBookings.js'
import { getDetailPath } from '../utils/chargers.js'
import { BOOKING_DURATIONS, bookingDates, formatBookingDate, formatBookingTime, kolkataDate } from '../utils/bookingTime.js'
import './CloudBooking.css'

function RequestQueue() {
  const account = useAccount()
  const now = useBookingClock()
  const [status, setStatus] = useState('confirmed')
  const list = useReservations({ adminUid: account.user.uid, status, enabled: account.admin })
  const [decision, setDecision] = useState(null)
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [edit,setEdit]=useState({date:'',time:'',durationMinutes:60})
  function choose(id,action,booking) {setDecision({id,action});setNote('');setFeedback(null);if(booking)setEdit({date:kolkataDate(booking.startAtMs),time:formatBookingTime(booking.startAtMs),durationMinutes:(booking.endAtMs-booking.startAtMs)/60000})}
  async function process(event) {
    event.preventDefault()
    if (pending || !decision) return
    setPending(true);setFeedback(null)
    try {
      const { getReservationStore } = await import('../data/reservationClient.js')
      if(decision.action==='reschedule')await getReservationStore().reschedule(decision.id,edit,account.user.uid,note)
      else await getReservationStore().processRequest(decision.id,decision.action,account.user.uid,note)
      setFeedback({error:false,text:decision.action==='reschedule'?'Booking rescheduled. The customer can see the new time and your note in My Bookings.':`Booking ${decision.action}. The customer can see the update in My Bookings.`});setDecision(null);await list.refresh()
    } catch(error) {setFeedback({error:true,text:bookingError(error)})} finally {setPending(false)}
  }
  return <section aria-labelledby="admin-requests"><div className="cloud-toolbar"><div><h2 id="admin-requests">Bookings</h2><p>Bookings confirm automatically. Reschedule or cancel only when a change is needed.</p></div><label>Status<select value={status} disabled={pending} onChange={e=>{setStatus(e.target.value);setDecision(null)}}><option value="all">All statuses</option>{RESERVATION_STATUSES.map(s=><option key={s} value={s}>{s==='pending'?'Legacy pending':s==='approved'?'Legacy approved':s[0].toUpperCase()+s.slice(1)}</option>)}</select></label><button className="btn btn-secondary" type="button" disabled={list.loading||pending} onClick={list.refresh}>Refresh bookings</button></div>
    {feedback&&<p className={feedback.error?'booking-error':'cloud-notice'} role={feedback.error?'alert':'status'}>{feedback.text}</p>}{list.error&&<p className="booking-error" role="alert">{list.error}</p>}{list.loading&&<p role="status">Loading bookings…</p>}
    {!list.loading&&!list.error&&!list.records.length&&<p className="cloud-card">No bookings match this status.</p>}
    <ul className="reservation-list">{list.records.map(b=><li key={b.id}><ReservationCard booking={b} now={now} admin>
      {decision?.id===b.id?<form className="decision-form" onSubmit={process}><h4>Confirm {decision.action==='reschedule'?'slot change':decision.action==='approved'?'legacy approval':decision.action==='rejected'?'rejection':'cancellation'}</h4>{decision.action==='reschedule'&&<fieldset className="admin-fields" disabled={pending}><legend className="visually-hidden">Replacement slot</legend><label>Date (IST)<select value={edit.date} onChange={e=>setEdit(s=>({...s,date:e.target.value}))}>{bookingDates(now).map(date=><option key={date} value={date}>{formatBookingDate(date)}</option>)}</select></label><label>Start time (IST)<input type="time" min="06:00" max="21:30" step="1800" required value={edit.time} onChange={e=>setEdit(s=>({...s,time:e.target.value}))}/></label><label>Duration<select value={edit.durationMinutes} onChange={e=>setEdit(s=>({...s,durationMinutes:Number(e.target.value)}))}>{BOOKING_DURATIONS.map(m=><option key={m} value={m}>{m} minutes</option>)}</select></label></fieldset>}<label>Decision note {['rejected','reschedule'].includes(decision.action)?'(required)':'(optional)'}<textarea maxLength={500} required={['rejected','reschedule'].includes(decision.action)} value={note} disabled={pending} onChange={e=>setNote(e.target.value)} /></label><p>This note is visible to the customer. Do not include private operational information.</p><div className="booking-actions"><button className="btn btn-primary" type="submit" disabled={pending}>{pending?'Saving decision…':'Confirm decision'}</button><button className="btn btn-secondary" type="button" disabled={pending} onClick={()=>setDecision(null)}>Go back</button></div></form>:<div className="booking-actions">{b.status==='pending'&&<><button className="btn btn-primary" type="button" disabled={pending||b.startAtMs<=now} onClick={()=>choose(b.id,'approved')}>Confirm legacy request</button><button className="btn btn-secondary" type="button" disabled={pending} onClick={()=>choose(b.id,'rejected')}>Reject request</button></>}{['confirmed','approved'].includes(b.status)&&canCancelReservation(b,now)&&<><button className="btn btn-secondary" type="button" disabled={pending} onClick={()=>choose(b.id,'reschedule',b)}>Change slot</button><button className="btn btn-secondary" type="button" disabled={pending} onClick={()=>choose(b.id,'cancelled')}>Cancel booking</button></>}</div>}
    </ReservationCard></li>)}</ul>{list.hasMore&&<button className="btn btn-secondary" type="button" disabled={list.loading||pending} onClick={list.loadMore}>Load more bookings</button>}
  </section>
}

export function ChargerEditor({ station, charger, onSaved }) {
  const account = useAccount()
  const existing = charger.adminSetting
  const [draft,setDraft] = useState({ stationId: station.id, chargerId: charger.id, ratedPowerKw: charger.ratedPowerKw ?? '',
    pricePerKwh: charger.pricePerKwh ?? '', connectorType: existing?.connectorType ?? (CONNECTORS.includes(charger.connectorType)?charger.connectorType:'Other'),
    operationalStatus: existing?.operationalStatus ?? charger.operationalStatus?.state ?? 'unknown', note: existing?.note ?? '',
    equipmentReference: existing?.equipmentReference ?? '', equipmentVerified: existing?.equipmentVerified ?? false, bookingEnabled: existing?.bookingEnabled ?? false, developmentOnly:existing?.developmentOnly??false })
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  const change = (key,value) => setDraft(s=>({...s,[key]:value}))
  async function save(event) {
    event.preventDefault();if(pending)return
    setPending(true);setError('')
    try {
      const { getReservationStore } = await import('../data/reservationClient.js')
      await getReservationStore().saveChargerSetting({...draft,ratedPowerKw:draft.ratedPowerKw===''?null:Number(draft.ratedPowerKw),pricePerKwh:draft.pricePerKwh===''?null:Number(draft.pricePerKwh)},account.user.uid,existing?.revision??0)
      await onSaved()
    } catch(failure) {setError(bookingError(failure))} finally {setPending(false)}
  }
  return <form className="cloud-card charger-editor" onSubmit={save} aria-busy={pending}><h3>Charger information and booking access</h3><p>Imported IDs, aggregate quantities and source attribution are preserved. Edits below are public admin-maintained values. Operating status does not mean a charger is unoccupied.</p>{error&&<p className="booking-error" role="alert">{error}</p>}
    <fieldset disabled={pending} className="admin-fields"><legend className="visually-hidden">Edit charger information</legend>
      <label>Rated power (kW)<input type="number" min="0.01" max="1000" step="any" placeholder="Unknown" value={draft.ratedPowerKw} onChange={e=>change('ratedPowerKw',e.target.value)}/></label>
      <label>Energy price (₹/kWh)<input type="number" min="0" max="1000" step="any" placeholder="Unknown" value={draft.pricePerKwh} onChange={e=>change('pricePerKwh',e.target.value)}/></label>
      <label>Connector<select value={draft.connectorType} onChange={e=>change('connectorType',e.target.value)}>{draft.developmentOnly&&!CONNECTORS.includes(draft.connectorType)&&<option value={draft.connectorType}>{draft.connectorType}</option>}{CONNECTORS.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Admin-reported operating status<select value={draft.operationalStatus} onChange={e=>setDraft(s=>({...s,operationalStatus:e.target.value,bookingEnabled:e.target.value==='operational'?s.bookingEnabled:false}))}><option value="unknown">Unknown</option><option value="operational">Operational</option><option value="out-of-service">Out of service</option></select></label>
      <label className="admin-wide">Public charger note<textarea maxLength={500} value={draft.note} onChange={e=>change('note',e.target.value)}/></label>
      <label className="admin-wide">{draft.developmentOnly?'Development schedule reference':'Physical equipment reference'}<input maxLength={80} value={draft.equipmentReference} disabled={Boolean(existing?.resourceId)} placeholder="Enter the operator’s stable equipment identifier" onChange={e=>change('equipmentReference',e.target.value)}/></label>
      <p className="admin-wide">{draft.developmentOnly?'This is an automatically assigned test schedule reference, not verified physical equipment.':'Use the same reference for connectors on the same physical charger so they share booking capacity. A reference becomes permanent after saving; do not invent units from an imported group quantity.'}</p>
      {!draft.developmentOnly&&<label className="admin-wide checkbox-field"><input type="checkbox" checked={draft.equipmentVerified} onChange={e=>setDraft(s=>({...s,equipmentVerified:e.target.checked,bookingEnabled:e.target.checked?s.bookingEnabled:false}))}/>I verified this exact equipment reference with the station operator.</label>}
      <label className="admin-wide checkbox-field"><input type="checkbox" checked={draft.bookingEnabled} onChange={e=>change('bookingEnabled',e.target.checked)}/>Enable instant bookings for this schedule.</label>
    </fieldset>
    <p className="booking-help">Disabling a schedule stops new bookings. Existing confirmed bookings keep their original terms. Reschedule or cancel them explicitly if a change is needed.</p>
    <button className="btn btn-primary" type="submit" disabled={pending}>{pending?'Saving charger…':'Save charger settings'}</button>
  </form>
}

function ChargerManagement() {
  const catalog=useStationCatalog()
  const [search,setSearch]=useState('')
  const [stationId,setStationId]=useState('')
  const [chargerId,setChargerId]=useState('')
  const [notice,setNotice]=useState('')
  const station=catalog.stations.find(s=>s.id===stationId)
  const charger=station?.chargers.find(c=>c.id===chargerId)
  const scoped=catalog.stationSettings?.[stationId]
  const {ensureStationSettings,settingsGeneration,developmentMode}=catalog
  const selectedStationExists=Boolean(station)
  const waitingForSettings=Boolean(catalog.ensureStationSettings&&station&&scoped?.status!=='ready')
  useEffect(()=>{if(selectedStationExists)ensureStationSettings?.(stationId)},[stationId,selectedStationExists,ensureStationSettings,settingsGeneration,developmentMode])
  const options=catalog.stations.filter(s=>s.id===stationId||`${s.name} ${s.address}`.toLowerCase().includes(search.toLowerCase()))
  return <section aria-labelledby="admin-chargers"><h2 id="admin-chargers">Charger management</h2><p>Choose an existing source-listed station and connector row. Development test schedules are available while development mode is on.</p><div className="cloud-card admin-fields"><label className="admin-wide">Filter station choices<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Station name, address or area"/></label><label>Station<select value={stationId} onChange={e=>{setStationId(e.target.value);setChargerId('');setNotice('')}}><option value="">Choose a station</option>{options.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Charger / connector row<select value={chargerId} disabled={!station} onChange={e=>{setChargerId(e.target.value);setNotice('')}}><option value="">Choose equipment</option>{station?.chargers.map((c,i)=><option key={c.id} value={c.id}>{i+1}. {c.connectorType||'Unknown connector'} · {c.ratedPowerKw??'Unknown'} kW · {c.recordKind==='aggregate'?'Imported group':c.label||c.id}</option>)}</select></label></div>
    {catalog.error&&<p className="booking-error" role="alert">{catalog.error}</p>}{notice&&<p className="cloud-notice" role="status">{notice}</p>}
    {station&&<p><Link to={getDetailPath(station.id)}>Open station details</Link> · <button className="text-button" type="button" onClick={catalog.refresh} disabled={catalog.status==='loading'}>Refresh station data</button></p>}
    {waitingForSettings&&<div className="cloud-card" role="status"><p>{scoped?.status==='error'?scoped.error:'Loading selected station settings...'}</p>{scoped?.status==='error'&&<button type="button" className="btn btn-secondary" onClick={()=>catalog.ensureStationSettings(stationId,{force:true})}>Retry station settings</button>}</div>}
    {charger&&!waitingForSettings&&<ChargerEditor key={`${station.id}:${charger.id}:${charger.adminSetting?.revision??0}`} station={station} charger={charger} onSaved={async()=>{setNotice('Charger settings saved in Firestore. Refreshing discovery…');await catalog.refresh()}}/>}
  </section>
}

function DevelopmentControls() {
  const catalog=useStationCatalog()
  const [confirm,setConfirm]=useState(false)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  async function changeMode(){
    setPending(true);setError('')
    try{const {getReservationStore}=await import('../data/reservationClient.js');await getReservationStore().setDevelopmentMode(!catalog.developmentMode);setConfirm(false);await catalog.refresh()}
    catch(failure){setError(bookingError(failure))}finally{setPending(false)}
  }
  return <section className={catalog.developmentMode?'development-notice':'cloud-card'} aria-label="Booking mode"><h2>{catalog.developmentMode?'Development booking mode is on':'Normal booking mode'}</h2><p>{catalog.developmentMode?'Prepared test schedules can be booked without email verification. They do not reserve physical chargers. Your normal charger configurations remain separate.':'Only enabled, verified equipment can be booked, and customers must verify their email.'} Existing booking history remains available in either mode.</p>{error&&<p className="booking-error" role="alert">{error}</p>}{confirm?<div className="booking-actions"><p>{catalog.developmentMode?'Turn off all development schedules for new bookings?':'Enable the prepared development test schedules and allow unverified email accounts to test bookings?'}</p><button className="btn btn-primary" type="button" disabled={pending} onClick={changeMode}>Confirm mode change</button><button className="btn btn-secondary" type="button" disabled={pending} onClick={()=>setConfirm(false)}>Keep current mode</button></div>:<button className="btn btn-secondary" type="button" disabled={catalog.status==='loading'} onClick={()=>setConfirm(true)}>{catalog.developmentMode?'Turn off development mode':'Enable development mode'}</button>}</section>
}

function AdminWorkspace() {
  const [tab,setTab]=useState('requests')
  return <><DevelopmentControls/><div className="admin-tabs" role="group" aria-label="Admin workspace"><button type="button" className="btn btn-secondary" aria-pressed={tab==='requests'} onClick={()=>setTab('requests')}>Bookings</button><button type="button" className="btn btn-secondary" aria-pressed={tab==='chargers'} onClick={()=>setTab('chargers')}>Charger management</button></div>{tab==='requests'?<RequestQueue/>:<ChargerManagement/>}</>
}
export default function AdminPage() { return <section className="container page cloud-page"><Link className="back-link" to="/">Back to discovery</Link><h1>Admin panel</h1><p className="cloud-notice">{REQUEST_NOTICE}</p><AccountGate admin><AdminWorkspace/></AccountGate></section> }
