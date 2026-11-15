import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { BOOKING_DURATIONS, bookingDates, formatBookingDate } from '../utils/bookingTime.js'
import { bookingSlots } from '../utils/bookings.js'
import BookingDetails from './BookingDetails.jsx'

function BookingForm({ station, charger, manager, now }) {
  const dates = bookingDates(now)
  const [date, setDate] = useState(() => dates[0] || '')
  const [time, setTime] = useState('')
  const [durationMinutes, setDuration] = useState(60)
  const [errors, setErrors] = useState({})
  const [confirmation, setConfirmation] = useState(null)
  const successRef = useRef(null)
  const errorRef = useRef(null)
  const draft = { stationId: station.id, chargerId: charger.id, date, time, durationMinutes }
  const slots = bookingSlots(draft, manager.bookings, now, [station])
  const selectedSlot = slots.find((slot) => slot.time === time)
  const dateExpired = !dates.includes(date)

  useEffect(() => { if (confirmation) successRef.current?.focus() }, [confirmation])
  useEffect(() => { if (Object.keys(errors).length) errorRef.current?.focus() }, [errors])

  async function submit(event) {
    event.preventDefault()
    if (manager.pending) return
    const result = await manager.create(draft)
    if (result.ok) { setConfirmation(result.booking); setErrors({}) }
    else setErrors(result.errors || { form: 'The demo booking could not be saved. Please try again.' })
  }

  if (confirmation) {
    const saved = manager.bookings.find((b) => b.id === confirmation.id)
    return (
      <section className="booking-card booking-confirmation" ref={successRef} tabIndex={-1} aria-labelledby="booking-success">
        <CheckCircle2 size={28} aria-hidden="true" />
        <h2 id="booking-success" role="status">
          {!saved ? 'This booking is no longer stored' : saved.status === 'cancelled' ? 'This demo booking was cancelled' : 'Demo booking saved'}
        </h2>
        <BookingDetails booking={saved || confirmation} station={station} charger={charger} />
        <div className="booking-actions">
          <Link className="btn btn-primary" to="/bookings">My Bookings</Link>
          <button className="btn btn-secondary" type="button" onClick={() => { setConfirmation(null); setTime('') }}>Choose another slot</button>
        </div>
      </section>
    )
  }

  return (
    <form className="booking-card booking-form" onSubmit={submit} noValidate aria-busy={manager.pending}>
      <h2>Choose your demo slot</h2>
      <p className="booking-help">Demo hours: 06:00–22:00. All dates and times use Asia/Kolkata (IST), regardless of your device timezone.</p>
      {Object.keys(errors).length > 0 && (
        <div className="booking-error" role="alert" tabIndex={-1} ref={errorRef}>
          <p>Check your selection. No booking was saved.</p>
          <ul>{Object.entries(errors).map(([key, message]) => <li key={key}>{message}</li>)}</ul>
        </div>
      )}
      <fieldset className="booking-inputs" disabled={manager.pending}>
        <legend className="visually-hidden">Booking date and duration</legend>
        <label htmlFor="booking-date">Date (IST)
          <select id="booking-date" value={date} aria-invalid={dateExpired || Boolean(errors.date)} onChange={(event) => { setDate(event.target.value); setTime(''); setErrors({}) }}>
            {dateExpired && <option value={date} disabled>Choose a new date</option>}
            {dates.map((day) => <option key={day} value={day}>{formatBookingDate(day)}</option>)}
          </select>
        </label>
        <label htmlFor="booking-duration">Duration
          <select id="booking-duration" value={durationMinutes} aria-invalid={Boolean(errors.duration)} onChange={(event) => { setDuration(Number(event.target.value)); setTime(''); setErrors({}) }}>
            {BOOKING_DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>
      </fieldset>
      {dateExpired && <p className="field-error" role="status">The selected date is outside the current seven-day window. Choose a new date.</p>}
      <fieldset className="booking-slots" disabled={manager.pending || !manager.ready} aria-describedby="slot-help">
        <legend>Start time (IST)</legend>
        <p className="booking-help" id="slot-help" role="status">
          {manager.ready ? `${slots.filter((slot) => !slot.reason).length} demo starts available in this browser for ${durationMinutes} minutes.` :
            'Saved bookings cannot be checked until browser storage is available.'}
          {manager.ready && !slots.some((slot) => !slot.reason) && ' Try another date or a shorter duration.'}
        </p>
        <div className="booking-slot-grid">
          {manager.ready && slots.map((slot) => (
            <label className="booking-slot" key={slot.time}>
              <input
                className="visually-hidden" type="radio" name="booking-start" value={slot.time}
                checked={time === slot.time} disabled={Boolean(slot.reason)}
                aria-label={`${slot.time} IST, ${slot.reason || 'open demo slot in this browser'}`}
                onChange={() => { setTime(slot.time); setErrors({}) }}
              />
              <span><b>{slot.time}</b><small>{slot.reason || 'Open demo slot'}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {selectedSlot?.reason && <p className="field-error" role="status">Your selected start is no longer available: {selectedSlot.reason}. Choose another slot.</p>}
      <p className="booking-help">Only this browser’s demo bookings are checked. Sample charger status does not determine these slots.</p>
      <button className="btn btn-primary" type="submit" disabled={manager.pending || !manager.ready || dateExpired || Boolean(selectedSlot?.reason)}>
        {manager.pending ? 'Saving demo booking…' : 'Confirm demo booking'}
      </button>
    </form>
  )
}

export default BookingForm
