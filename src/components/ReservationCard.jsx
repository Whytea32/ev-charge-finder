import { Link } from 'react-router-dom'
import { formatBookingDate, formatBookingTime, kolkataDate } from '../utils/bookingTime.js'
import { formatPower, getDetailPath } from '../utils/chargers.js'
import { DEVELOPMENT_NOTICE, reservationLabel } from '../utils/cloudBookings.js'

export default function ReservationCard({ booking: b, now, admin = false, children }) {
  return <article className="cloud-card reservation-card">
    <header><span className={`reservation-status status-${b.status}`}>{reservationLabel(b, now)}</span><small>Booking {b.id}</small></header>
    {b.developmentOnly&&<p className="development-notice">{DEVELOPMENT_NOTICE}</p>}
    <h3>{b.snapshot.stationName}</h3>
    <p>{b.snapshot.equipmentReference} · {formatPower(b.snapshot.ratedPowerKw)} · {b.snapshot.connectorType}</p>
    <p><strong>{formatBookingDate(kolkataDate(b.startAtMs))}</strong><br />{formatBookingTime(b.startAtMs)}–{formatBookingTime(b.endAtMs)} IST</p>
    <p>{b.snapshot.pricePerKwh === null ? 'Energy price not listed; confirm with the operator.' : `Listed energy price at booking: ₹${b.snapshot.pricePerKwh}/kWh. No payment is collected.`}</p>
    {admin && <p className="reservation-customer">Customer: {b.ownerEmail}</p>}
    {b.status === 'pending' && b.startAtMs <= now && <p className="booking-help">This start time has passed without approval. It cannot be approved.</p>}
    {b.decisionNote && <p className="reservation-note">Decision note: {b.decisionNote}</p>}
    <Link to={getDetailPath(b.stationId)}>Open station details</Link>
    {children}
  </article>
}
