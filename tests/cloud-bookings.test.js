import assert from 'node:assert/strict'
import test from 'node:test'
import { applyChargerSettings, canBookCharger, canCancelReservation, developmentChargerSetting, lockIdFor, reservationLabel, reservationRange, reservationSlots, resourceIdFor, settingIdFor, shouldRefreshGeneratedConnector, validateChargerSetting } from '../src/utils/cloudBookings.js'
import { filterStations } from '../src/utils/filterStations.js'

const input = { stationId: 'source:opaque', chargerId: 'group:abc', ratedPowerKw: 60, pricePerKwh: 20, connectorType: 'CCS2', operationalStatus: 'operational', note: 'Verified equipment reference only', equipmentReference: ' UNIT-01 ', equipmentVerified: true, bookingEnabled: true }
const now = Date.parse('2026-11-15T20:00:00Z') // 01:30 IST on 16 November.

test('cloud slots use IST dates and reject past, out-of-hours and expired selections', () => {
  const slot = reservationRange({ date:'2026-11-16',time:'06:00',durationMinutes:120 },now)
  assert.equal(slot.startAtMs,Date.parse('2026-11-16T06:00:00+05:30'))
  assert.equal(reservationSlots(slot).length,4)
  const last = reservationRange({ date:'2026-11-22',time:'21:30',durationMinutes:30 },now)
  assert.equal(reservationSlots(last).length,1)
  for (const draft of [
    {date:'2026-11-15',time:'22:00',durationMinutes:30},
    {date:'2026-11-23',time:'06:00',durationMinutes:30},
    {date:'2026-11-16',time:'05:30',durationMinutes:30},
    {date:'2026-11-16',time:'21:30',durationMinutes:60},
    {date:'2026-11-16',time:'06:15',durationMinutes:30},
    {date:'2026-11-16',time:'06:00',durationMinutes:45},
  ]) assert.throws(()=>reservationRange(draft,now),/future slot/)
})

test('same physical references share locks across connectors and identities cannot collide on separators', () => {
  assert.equal(resourceIdFor('s',' UNIT-01 '),resourceIdFor('s','unit-01'))
  assert.notEqual(resourceIdFor('a~b','c'),resourceIdFor('a','b~c'))
  assert.notEqual(settingIdFor('a','b/c'),settingIdFor('a/b','c'))
  const range=reservationRange({date:'2026-11-16',time:'08:00',durationMinutes:60},now)
  const adjacent=reservationRange({date:'2026-11-16',time:'09:00',durationMinutes:30},now)
  assert.ok(!reservationSlots(range).includes(reservationSlots(adjacent)[0]))
  assert.equal(lockIdFor('equipment',range.startAtMs),`equipment_${range.startAtMs}`)
})

test('bookable settings require explicit verified equipment and valid operational metadata', () => {
  const safe=validateChargerSetting(input)
  assert.equal(safe.equipmentReference,'UNIT-01')
  for (const change of [{equipmentVerified:false},{equipmentReference:''},{operationalStatus:'out-of-service'},{ratedPowerKw:Infinity},{ratedPowerKw:-1},{pricePerKwh:-1},{pricePerKwh:NaN},{connectorType:'<unknown>'},{note:'x'.repeat(501)},{equipmentReference:'bad\nreference'}]) assert.throws(()=>validateChargerSetting({...input,...change}))
  assert.equal(validateChargerSetting({...input,bookingEnabled:false,equipmentVerified:false,equipmentReference:'',ratedPowerKw:null,pricePerKwh:null,operationalStatus:'unknown'}).bookingEnabled,false)
})

test('admin overlays preserve station/charger IDs, aggregate quantities, sources and original model data', () => {
  const original=[{id:input.stationId,isDemoData:false,sources:[{provider:'Test source'}],chargers:[{id:input.chargerId,recordKind:'aggregate',quantity:7,ratedPowerKw:30,connectorType:'Type 2',pricePerKwh:null}]}]
  const before=structuredClone(original)
  const setting={...validateChargerSetting(input),schemaVersion:1,revision:1,id:settingIdFor(input.stationId,input.chargerId)}
  const modified=applyChargerSettings(original,[setting])
  assert.deepEqual(original,before)
  assert.equal(modified[0].id,input.stationId)
  assert.equal(modified[0].chargers[0].id,input.chargerId)
  assert.equal(modified[0].chargers[0].quantity,7)
  assert.equal(modified[0].chargers[0].recordKind,'aggregate')
  assert.equal(modified[0].chargers[0].adminSetting.bookingEnabled,true)
  assert.equal(filterStations(modified,60,'',{connector:'CCS2',maxPrice:20}).length,1)
  assert.equal(filterStations(modified,60,'',{connector:'Type 2'}).length,0)
  assert.deepEqual(modified[0].sources,original[0].sources)
  assert.deepEqual(applyChargerSettings(original,[{...setting,resourceId:'forged'},{...setting,id:'stale'},{...setting,revision:0}]),original)
  assert.deepEqual(applyChargerSettings([{...original[0],archived:true}],[setting]),[{...original[0],archived:true}])
})

test('request statuses and cancellation respect exact start/end boundaries', () => {
  const b={status:'approved',startAtMs:now+60000,endAtMs:now+3600000}
  assert.equal(reservationLabel(b,now),'Confirmed in app')
  assert.equal(canCancelReservation(b,now),true)
  assert.equal(canCancelReservation(b,b.startAtMs),false)
  assert.equal(reservationLabel(b,b.startAtMs),'In progress in app')
  assert.equal(reservationLabel(b,b.endAtMs),'Completed in app')
  assert.equal(reservationLabel({...b,status:'pending'},now),'Legacy pending request')
  assert.equal(canCancelReservation({...b,status:'cancelled'},now),false)
  assert.equal(canCancelReservation({...b,status:'rejected'},now),false)
})

test('development schedules are reversible, explicit test resources and preserve source quantities',()=>{
  const station={id:'source:station',isDemoData:false,chargers:[{id:'group:one',recordKind:'aggregate',quantity:8,ratedPowerKw:60,pricePerKwh:null,connectorType:'CCS2',operationalStatus:{state:'unknown'}}]}
  const dev={...developmentChargerSetting(station,station.chargers[0]),id:settingIdFor(station.id,'group:one'),schemaVersion:1,revision:1}
  assert.equal(dev.equipmentVerified,false)
  assert.equal(dev.operationalStatus,'unknown')
  assert.ok(dev.resourceId.startsWith('dev:'))
  assert.throws(()=>validateChargerSetting({...dev,equipmentVerified:true}),/cannot be labelled/)
  const active=applyChargerSettings([station],[dev],true)[0]
  assert.equal(canBookCharger(active.chargers[0]),true)
  assert.equal(active.chargers[0].quantity,8)
  assert.equal(active.chargers[0].recordKind,'aggregate')
  assert.deepEqual(applyChargerSettings([station],[dev],false),[station])
  assert.equal(canBookCharger(station.chargers[0]),false)
})

test('development retains source connector labels and only repairs untouched generated Other labels',()=>{
  const station={id:'source:fixture'}
  const charger={id:'group:fixture',ratedPowerKw:50,pricePerKwh:null,connectorType:'CCS2 + CHAdeMO + Type 2'}
  const generated=developmentChargerSetting(station,charger)
  assert.equal(generated.connectorType,charger.connectorType)
  const existing={...generated,connectorType:'Other',schemaVersion:1,revision:1}
  assert.equal(shouldRefreshGeneratedConnector(existing,generated),true)
  for(const patch of [{revision:2},{note:'Edited by admin'},{ratedPowerKw:60},{bookingEnabled:false},{developmentOnly:false},{connectorType:'Type 2'}])assert.equal(shouldRefreshGeneratedConnector({...existing,...patch},generated),false)
  assert.throws(()=>validateChargerSetting({...generated,connectorType:'x'.repeat(121)}))
  assert.throws(()=>validateChargerSetting({...input,connectorType:charger.connectorType}))
})
