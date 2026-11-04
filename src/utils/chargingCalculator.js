export function calculateCharging(values) {
  const numbers = {}
  const errors = {}
  const labels = { batteryKwh: 'Battery capacity', currentSoc: 'Current charge', targetSoc: 'Target charge', powerKw: 'Charger power', pricePerKwh: 'Price' }
  for (const [key, label] of Object.entries(labels)) {
    const raw = values[key]
    const number = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN
    if (!Number.isFinite(number)) errors[key] = `Enter a valid ${label.toLowerCase()}.`
    numbers[key] = number
  }
  const { batteryKwh, currentSoc, targetSoc, powerKw, pricePerKwh } = numbers
  if (Number.isFinite(batteryKwh) && batteryKwh <= 0) errors.batteryKwh = 'Battery capacity must be above zero.'
  if (Number.isFinite(powerKw) && powerKw <= 0) errors.powerKw = 'Charger power must be above zero.'
  if (Number.isFinite(pricePerKwh) && pricePerKwh < 0) errors.pricePerKwh = 'Price cannot be negative.'
  for (const key of ['currentSoc', 'targetSoc']) {
    if (Number.isFinite(numbers[key]) && (numbers[key] < 0 || numbers[key] > 100)) errors[key] = 'Charge must be between 0 and 100%.'
  }
  if (!errors.currentSoc && !errors.targetSoc && targetSoc <= currentSoc) errors.targetSoc = 'Target charge must exceed current charge.'
  if (Object.keys(errors).length) return { valid: false, errors }
  const energyKwh = batteryKwh * ((targetSoc - currentSoc) / 100)
  const durationMinutes = energyKwh / powerKw * 60
  const costInr = energyKwh * pricePerKwh
  if (![energyKwh, durationMinutes, costInr].every(Number.isFinite) || energyKwh <= 0 || durationMinutes <= 0 || durationMinutes > Number.MAX_SAFE_INTEGER) {
    return { valid: false, errors: { form: 'These values are outside the supported calculation range. Enter realistic charging values.' } }
  }
  return { valid: true, energyKwh, durationMinutes, costInr, errors: {} }
}

export function formatDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return 'Duration unavailable'
  const rounded = Math.max(1, Math.ceil(minutes))
  const hours = Math.floor(rounded / 60)
  const remaining = rounded % 60
  return hours ? `${hours} h${remaining ? ` ${remaining} min` : ''}` : `${remaining} min`
}

export function formatInr(value) {
  return Number.isFinite(value) && value >= 0 ?
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value) : 'Price unavailable'
}

export function getCalculatorPath(stationId, chargerId) {
  return `/calculator?${new URLSearchParams({ station: String(stationId), charger: chargerId })}`
}
