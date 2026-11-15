import { DEMO_BOOKING_NOTICE } from '../utils/bookingTime.js'

export default function BookingNotice() {
  return (
    <div className="demo-note booking-notice">
      <strong>{DEMO_BOOKING_NOTICE}</strong>
      <p>Saved only in this browser for this site. Bookings are not shared between users or devices and do not represent real charger availability.</p>
    </div>
  )
}
