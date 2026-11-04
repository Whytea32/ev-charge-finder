import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateCharging, formatDuration, formatInr, getCalculatorPath } from '../src/utils/chargingCalculator.js'

const base = { batteryKwh: '60', currentSoc: '20', targetSoc: '80', powerKw: '60', pricePerKwh: '18' }

test('calculator applies the specified energy, ideal time and cost formulas', () => {
  const result = calculateCharging(base)
  assert.equal(result.valid, true)
  assert.equal(result.energyKwh, 36)
  assert.equal(result.durationMinutes, 36)
  assert.equal(result.costInr, 648)
  assert.equal(calculateCharging({ ...base, pricePerKwh: 0 }).costInr, 0)
  assert.equal(calculateCharging({ ...base, currentSoc: 0, targetSoc: 100 }).energyKwh, 60)
})

test('blank, non-finite, negative and invalid SOC inputs have field-level errors', () => {
  for (const key of Object.keys(base)) {
    for (const value of ['', ' ', null, undefined, NaN, Infinity, 'not a number']) {
      const result = calculateCharging({ ...base, [key]: value })
      assert.equal(result.valid, false, `${key}: ${value}`)
      assert.ok(result.errors[key])
    }
  }
  for (const overrides of [{ powerKw: 0 }, { batteryKwh: -1 }, { currentSoc: -1 }, { targetSoc: 101 }, { pricePerKwh: -1 }, { targetSoc: 20 }, { targetSoc: 10 }]) {
    assert.equal(calculateCharging({ ...base, ...overrides }).valid, false)
  }
})

test('overflow and extreme values cannot produce Infinity or negative estimates', () => {
  assert.equal(calculateCharging({ ...base, batteryKwh: 1e308, pricePerKwh: 1e308 }).valid, false)
  assert.equal(calculateCharging({ ...base, powerKw: Number.MIN_VALUE }).valid, false)
})

test('duration and INR formatting are readable, including multi-hour sessions', () => {
  assert.equal(formatDuration(36), '36 min')
  assert.equal(formatDuration(90), '1 h 30 min')
  assert.equal(formatDuration(120), '2 h')
  assert.equal(formatDuration(0.1), '1 min')
  assert.equal(formatDuration(Infinity), 'Duration unavailable')
  assert.ok(formatInr(123456.5).includes('1,23,456.50'))
  assert.equal(formatInr(NaN), 'Price unavailable')
  const url = new URL(getCalculatorPath(1, 'st1-c3'), 'https://example.test')
  assert.equal(url.searchParams.get('station'), '1')
  assert.equal(url.searchParams.get('charger'), 'st1-c3')
})
