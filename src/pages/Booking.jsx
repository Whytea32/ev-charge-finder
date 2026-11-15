import { Link, useSearchParams } from 'react-router-dom'
import { getStationById } from '../data/stationRepository.js'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { formatPower, getDetailPath } from '../utils/chargers.js'
import { useBookingClock } from '../hooks/useBookingClock.js'
import BookingNotice from '../components/BookingNotice.jsx'
import BookingStorageStatus from '../components/BookingStorageStatus.jsx'
import BookingForm from '../components/BookingForm.jsx'
import { canBookDemoCharger } from '../data/stationAdapter.js'
import './Booking.css'

function Booking({ manager }) {
  useStationCatalog()
  const [params] = useSearchParams()
  const now = useBookingClock()
  const station = getStationById(params.get('station'))
  const charger = station?.chargers.find((c) => c.id === params.get('charger'))
  return (
    <section className="container page booking-page">
      <Link className="back-link" to={station ? getDetailPath(station.id) : '/#stations'}>{station ? 'Back to station' : 'Find charging stations'}</Link>
      <h1>Book a demo charging slot</h1>
      <BookingNotice />
      <BookingStorageStatus manager={manager} />
      {!canBookDemoCharger(station, charger) ? (
        <div className="empty-state">
          <h2>Choose a valid charger</h2>
          <p>Demo booking requires an individually identified charger at a demo station. Choose Book demo slot from its station details.</p>
          <Link className="btn btn-primary" to={station ? getDetailPath(station.id) : '/#stations'}>Choose a charger</Link>
        </div>
      ) : (
        <>
          <header className="booking-charger">
            <h2>{station.name}</h2>
            <p>{station.area || station.address}</p>
            <p><strong>{charger.label || charger.id}</strong> · {formatPower(charger.ratedPowerKw)} · {charger.connectorType || 'Connector not listed'}</p>
          </header>
          <BookingForm key={charger.id} station={station} charger={charger} manager={manager} now={now} />
        </>
      )}
    </section>
  )
}

export default Booking
