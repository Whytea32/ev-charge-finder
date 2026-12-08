import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AccountGate } from './Account.jsx'
import { useAccount } from '../hooks/useAccount.jsx'
import { useReservations } from '../hooks/useReservations.js'
import { useBookingClock } from '../hooks/useBookingClock.js'
import { canCancelReservation, REQUEST_NOTICE } from '../utils/cloudBookings.js'
import { bookingError } from '../data/reservationStore.js'
import ReservationCard from '../components/ReservationCard.jsx'
import './CloudBooking.css'

function CustomerBookings() {
  const account = useAccount()
  const list = useReservations({ ownerUid: account.user?.uid, enabled: Boolean(account.user) })
  const now = useBookingClock()
  const [confirm, setConfirm] = useState(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState(null)
  async function cancel(id) {
    setPending(true); setNotice(null)
    try {
      const { getReservationStore } = await import('../data/reservationClient.js')
      await getReservationStore().processRequest(id,'cancelled',account.user.uid)
      setConfirm(null); setNotice({error:false,text:'Booking cancelled. Any approved time slot has been released in this app.'}); await list.refresh()
    } catch (failure) { setNotice({error:true,text:bookingError(failure)}) } finally { setPending(false) }
  }
  const groups = [ ['Upcoming bookings',b=>['pending','approved','confirmed'].includes(b.status)&&b.endAtMs>now], ['Past bookings',b=>['pending','approved'].includes(b.status)&&b.endAtMs<=now], ['Rejected and cancelled',b=>['rejected','cancelled'].includes(b.status)] ]
  return <><div className="cloud-toolbar"><p>Signed in as {account.user.email}. Bookings are saved to your account.</p><button type="button" className="btn btn-secondary" onClick={list.refresh} disabled={list.loading||pending}>Refresh bookings</button></div>
    {notice&&<p className={notice.error?'booking-error':'cloud-notice'} role={notice.error?'alert':'status'}>{notice.text}</p>}
    {list.error&&<p className="booking-error" role="alert">{list.error}</p>}{list.loading&&<p role="status">Loading bookings…</p>}
    {!list.loading&&!list.error&&!list.records.length&&<div className="empty-state"><h2>No bookings yet</h2><p>Open a station and choose Book slot beside an enabled schedule.</p><Link className="btn btn-primary" to="/#stations">Find a charger</Link></div>}
    {groups.map(([title,matches])=><section className="reservation-group" key={title}><h2>{title}</h2>{!list.records.some(matches)?<p className="booking-help">No bookings in this section among the loaded records.</p>:<ul className="reservation-list">{list.records.filter(matches).map(b=><li key={b.id}><ReservationCard booking={b} now={now}>{canCancelReservation(b,now)&&(confirm===b.id?<div className="booking-actions" role="group" aria-label="Confirm booking cancellation"><p>Cancel this booking and release its slot in this app?</p><button type="button" className="btn btn-primary" disabled={pending} onClick={()=>cancel(b.id)}>Yes, cancel booking</button><button type="button" className="btn btn-secondary" disabled={pending} onClick={()=>setConfirm(null)}>Keep booking</button></div>:<button type="button" className="btn btn-secondary" disabled={pending} onClick={()=>setConfirm(b.id)}>Cancel booking</button>)}</ReservationCard></li>)}</ul>}</section>)}
    {list.hasMore&&<button className="btn btn-secondary" type="button" disabled={list.loading} onClick={list.loadMore}>Load older requests</button>}
  </>
}
export default function BookingCenter({ demoCount = 0 }) {
  return <section className="container page cloud-page"><h1>My Bookings</h1><p className="cloud-notice">{REQUEST_NOTICE}</p><AccountGate><CustomerBookings/></AccountGate><aside className="cloud-legacy"><h2>Earlier browser-only demo bookings</h2><p>Your old demo records remain in this browser and are separate from cloud requests.</p><Link to="/demo-bookings">Open demo booking history ({demoCount})</Link></aside></section>
}
