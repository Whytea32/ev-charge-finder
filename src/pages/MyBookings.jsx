import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { useBookingClock } from '../hooks/useBookingClock.js'
import { bookingStatus, findBookingCharger } from '../utils/bookings.js'
import BookingDetails from '../components/BookingDetails.jsx'
import BookingNotice from '../components/BookingNotice.jsx'
import BookingStorageStatus from '../components/BookingStorageStatus.jsx'
import './Booking.css'

const GROUPS = [
  ['upcoming', 'Upcoming'], ['in-progress', 'In progress (demo time window)'],
  ['past', 'Past'], ['cancelled', 'Cancelled'],
]

function MyBookings({ manager }) {
  const { knownStations: stations } = useStationCatalog()
  const now = useBookingClock()
  const [confirmId, setConfirmId] = useState(null)
  const [notice, setNotice] = useState(null)

  async function cancel(id) {
    const result = await manager.cancel(id)
    setConfirmId(null)
    setNotice(result.ok ? { error: false, text: 'Demo booking cancelled. Its slot is free again in this browser.' } :
      { error: true, text: result.errors?.form || 'The demo booking could not be cancelled. Please retry.' })
  }

  return (
    <section className="container page booking-page">
      <Link className="back-link" to="/#stations">Back to discovery</Link>
      <h1>My Bookings</h1>
      <BookingNotice />
      <BookingStorageStatus manager={manager} />
      {notice && <p className={notice.error ? 'booking-error' : 'demo-note'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {!manager.bookings.length ? (
        <div className="empty-state">
          <CalendarDays size={28} aria-hidden="true" />
          <h2>{manager.ready ? 'No demo bookings yet' : 'Saved bookings are unavailable'}</h2>
          <p>{manager.ready ? 'Your existing browser-only demo bookings appear here. Real station reservations need a charging-provider integration and are not available yet.' : 'Retry saved bookings above. No bookings have been changed.'}</p>
          <Link className="btn btn-primary" to="/#stations">Find a charger</Link>
        </div>
      ) : GROUPS.map(([status, heading]) => {
        const group = manager.bookings.filter((booking) => bookingStatus(booking, now) === status)
          .sort((a, b) => status === 'upcoming' ? Date.parse(a.startAt) - Date.parse(b.startAt) : Date.parse(b.startAt) - Date.parse(a.startAt))
        return (
          <section className="booking-group" key={status} aria-labelledby={`bookings-${status}`}>
            <h2 id={`bookings-${status}`}>{heading} <span>({group.length})</span></h2>
            {!group.length ? <p className="booking-help">No {status === 'in-progress' ? 'in-progress' : status} demo bookings.</p> : (
              <ul className="booking-history">
                {group.map((booking) => {
                  const { station, charger } = findBookingCharger(stations, booking.stationId, booking.chargerId)
                  return (
                    <li className="booking-card" key={booking.id}>
                      <p className={`booking-status booking-status-${status}`}>{status === 'in-progress' ? 'Demo time window in progress' : heading}</p>
                      <BookingDetails booking={booking} station={station} charger={charger} />
                      {status === 'upcoming' && (
                        confirmId === booking.id ? (
                          <div className="booking-cancel-confirm" role="group" aria-label="Confirm demo booking cancellation">
                            <p>Cancel this demo booking and release its slot in this browser?</p>
                            <div className="booking-actions">
                              <button type="button" className="btn btn-primary btn-sm" disabled={manager.pending || !manager.ready} onClick={() => cancel(booking.id)}>{manager.pending ? 'Cancelling…' : 'Yes, cancel demo booking'}</button>
                              <button type="button" className="btn btn-secondary btn-sm" disabled={manager.pending} onClick={() => setConfirmId(null)}>Keep booking</button>
                            </div>
                          </div>
                        ) : <button type="button" className="btn btn-secondary btn-sm" disabled={manager.pending || !manager.ready} onClick={() => { setConfirmId(booking.id); setNotice(null) }}>Cancel demo booking</button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </section>
  )
}

export default MyBookings
