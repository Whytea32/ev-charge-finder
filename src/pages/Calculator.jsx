import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Calculator as CalculatorIcon } from 'lucide-react'
import { getStationById } from '../data/stationRepository.js'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { calculateCharging, formatDuration, formatInr } from '../utils/chargingCalculator.js'
import { getDetailPath } from '../utils/chargers.js'
import './Calculator.css'

const FIELDS = [
  { key: 'batteryKwh', label: 'Battery capacity (kWh)', min: 0 },
  { key: 'currentSoc', label: 'Current charge (%)', min: 0, max: 100 },
  { key: 'targetSoc', label: 'Target charge (%)', min: 0, max: 100 },
  { key: 'powerKw', label: 'Charger power (kW)', min: 0 },
  { key: 'pricePerKwh', label: 'Electricity price (₹/kWh)', min: 0 },
]

function CalculatorForm({ charger }) {
  const defaults = {
    batteryKwh: '60', currentSoc: '20', targetSoc: '80',
    powerKw: String(charger ? charger.ratedPowerKw ?? '' : 60),
    pricePerKwh: String(charger ? charger.pricePerKwh ?? '' : 18),
  }
  const [values, setValues] = useState(defaults)
  const result = calculateCharging(values)
  return (
    <div className="calculator-layout">
      <form className="calculator-form" noValidate onSubmit={(event) => event.preventDefault()}>
        <h2>Your charging plan</h2>
        <div className="calculator-fields">
          {FIELDS.map(({ key, label, min, max }) => (
            <label className="calculator-field" key={key}>
              <span>{label}</span>
              <input
                type="number" min={min} max={max} step="any" required value={values[key]}
                onChange={(event) => setValues((previous) => ({ ...previous, [key]: event.target.value }))}
                aria-invalid={Boolean(result.errors[key])} aria-describedby={result.errors[key] ? `${key}-error` : undefined}
              />
              {result.errors[key] && <span id={`${key}-error`} className="field-error">{result.errors[key]}</span>}
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setValues(defaults)}>Reset inputs</button>
      </form>
      <section className="calculator-results" aria-labelledby="estimate-heading" aria-live="polite" aria-atomic="true">
        <CalculatorIcon size={24} aria-hidden="true" />
        <h2 id="estimate-heading">Charging estimate</h2>
        {result.valid ? (
          <dl>
            <div><dt>Energy needed</dt><dd>{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(result.energyKwh)} <small>kWh</small></dd></div>
            <div><dt>Ideal charging duration</dt><dd>{formatDuration(result.durationMinutes)}</dd></div>
            <div><dt>Estimated energy cost</dt><dd>{formatInr(result.costInr)}</dd></div>
          </dl>
        ) : <p>{result.errors.form || 'Check the highlighted inputs to see your estimate.'}</p>}
        <p className="estimate-note">
          Ideal estimate using constant charger power. Actual time varies with charging curves,
          temperature and your vehicle’s charging limit. Cost excludes charging losses, taxes,
          parking and session fees. Check the station's tariff and additional fees before travelling.
        </p>
      </section>
    </div>
  )
}

function Calculator() {
  useStationCatalog()
  const [params] = useSearchParams()
  const station = getStationById(params.get('station'))
  const charger = station?.chargers.find((c) => c.id === params.get('charger'))
  return (
    <section className="container page calculator-page">
      <Link className="back-link" to={station ? getDetailPath(station.id) : '/#stations'}>
        {station ? 'Back to station' : 'Find charging stations'}
      </Link>
      <h1>Plan your charge</h1>
      <p className="tool-intro">
        Estimate the energy, time and cost of your next charge.
        {charger ? ` Prefilled with ${station.name} · ${charger.ratedPowerKw ?? 'unknown'} kW${station.isDemoData ? ' (demo)' : ''}.` : ' Starting values are illustrative; enter your vehicle and charger details.'}
      </p>
      <CalculatorForm key={charger?.id ?? 'default'} charger={charger} />
    </section>
  )
}

export default Calculator
