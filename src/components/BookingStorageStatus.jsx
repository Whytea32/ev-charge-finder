export default function BookingStorageStatus({ manager }) {
  return (
    <>
      {manager.error && (
        <div className="booking-error" role="alert">
          <p>{manager.error}</p>
          <button className="btn btn-secondary btn-sm" type="button" onClick={manager.refresh} disabled={manager.pending}>Retry saved bookings</button>
        </div>
      )}
      {manager.warning && <p className="demo-note" role="status">{manager.warning}</p>}
    </>
  )
}
