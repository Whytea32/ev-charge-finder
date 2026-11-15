import { Link } from 'react-router-dom'
import { formatPower, getDetailPath } from '../utils/chargers.js'
import { formatBookingWindow } from '../utils/bookingTime.js'

export default function BookingDetails({ booking, station, charger }) {
  return (
    <dl className="booking-details">
      <div><dt>Station</dt><dd>{station ? <Link to={getDetailPath(station.id)}>{station.name}</Link> : 'Station no longer listed'}</dd></div>
      <div><dt>Charger</dt><dd>{charger ? `${charger.label || charger.id} · ${formatPower(charger.ratedPowerKw)} · ${charger.connectorType || 'Connector not listed'}` : 'Charger no longer listed'}</dd></div>
      <div><dt>Slot</dt><dd>{formatBookingWindow(booking)}</dd></div>
      <div><dt>Duration</dt><dd>{(Date.parse(booking.endAt) - Date.parse(booking.startAt)) / 60_000} minutes</dd></div>
      <div><dt>Demo booking ID</dt><dd className="booking-id">{booking.id}</dd></div>
    </dl>
  )
}
