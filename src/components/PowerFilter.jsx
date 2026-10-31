import { POWER_FILTER_OPTIONS } from '../utils/chargers.js'
import './PowerFilter.css'

const OPTIONS = ['all', ...POWER_FILTER_OPTIONS]

// The signature control: pick a rated charger power (60 / 90 / 120 kW) or All.
// Built from native radio inputs, so arrow keys, focus and screen readers work
// without extra code. Each option shows how many stations it would return.
function PowerFilter({ selected, onChange, counts }) {
  return (
    <fieldset className="power-filter">
      <legend className="visually-hidden">Charger power</legend>
      {OPTIONS.map((option) => {
        const count = counts[option] ?? 0
        return (
          <label key={option} className="power-option">
            <input
              type="radio"
              name="power"
              className="power-input"
              value={option}
              checked={selected === option}
              onChange={() => onChange(option)}
            />
            <span className="power-segment">
              <span className="power-value">
                {option === 'all' ? 'All' : option}
                {option !== 'all' && <span className="power-unit">kW</span>}
              </span>
              <span className="power-count">
                {count} {count === 1 ? 'station' : 'stations'}
              </span>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

export default PowerFilter
