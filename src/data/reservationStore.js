import * as lite from 'firebase/firestore/lite'
import { normalizeStation } from './stationModel.js'
import { toStationView } from './stationAdapter.js'
import { slotTimestamp } from '../utils/bookingTime.js'
import { canCancelReservation, lockIdFor, reservationRange, reservationSlots, settingIdFor, validateChargerSetting } from '../utils/cloudBookings.js'

export function createReservationStore(db, api = lite) {
  const { collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, startAfter, where } = api
  const ref = (name, id) => doc(db, name, id)
  function checkSetting(setting, stationId, chargerId) {
    const safe = validateChargerSetting(setting)
    if (safe.stationId !== stationId || safe.chargerId !== chargerId || !safe.bookingEnabled || (!safe.developmentOnly&&!safe.equipmentVerified) || setting.resourceId !== safe.resourceId) throw new Error('This charger is not enabled for booking. Refresh its station details.')
    return safe
  }
  function checkStation(snapshot, chargerId) {
    const model = snapshot.exists() ? normalizeStation(snapshot.data()) : null
    const station = model && toStationView(model)
    if (!station || station.isDemoData || station.publicationStatus !== 'published' || !station.chargers.some((c) => c.id === chargerId)) throw new Error('This station or charger is no longer published. Refresh station details.')
    return station
  }
  const terms = (station, setting) => ({ stationName: station.name, equipmentReference: setting.equipmentReference,
    connectorType: setting.connectorType, ratedPowerKw: setting.ratedPowerKw, pricePerKwh: setting.pricePerKwh })
  return {
    async createRequest(user, stationId, chargerId, draft, requestId = crypto.randomUUID(), expected = null) {
      if (!user?.uid || !user.email || !/^[A-Za-z0-9_-]{10,100}$/.test(requestId)) throw new Error('Sign in to book a slot.')
      const range = reservationRange(draft)
      const settingId = settingIdFor(stationId, chargerId)
      const bookingRef = ref('reservations', requestId)
      await runTransaction(db, async (tx) => {
        const previous = await tx.get(bookingRef)
        if (previous.exists()) {
          const saved = previous.data()
          if (saved.ownerUid === user.uid && saved.settingId === settingId && saved.startAtMs === range.startAtMs && saved.endAtMs === range.endAtMs && ['confirmed','approved'].includes(saved.status)) return
          throw new Error('This request was already saved. Check My Bookings before submitting another.')
        }
        const mode=await tx.get(ref('bookingConfig','public'))
        const developmentMode=mode.exists()&&mode.data().developmentMode===true
        const setting = await tx.get(ref(developmentMode?'developmentChargerSettings':'chargerSettings', settingId))
        if (!setting.exists()) throw new Error('An admin must enable this charger before it can accept requests.')
        const safe = checkSetting(setting.data(), stationId, chargerId)
        if(expected&&['resourceId','developmentOnly','ratedPowerKw','connectorType','pricePerKwh'].some(key=>expected[key]!==safe[key]))throw new Error('Charger details or booking mode changed. Refresh charger information and review the slot before booking.')
        if(safe.developmentOnly!==developmentMode)throw new Error('Booking mode changed. Refresh charger data and retry.')
        if(!safe.developmentOnly&&!user.emailVerified)throw new Error('Verify your email address before booking outside development mode.')
        const station = checkStation(await tx.get(ref('stations', stationId)), chargerId)
        const quotaRef = ref('reservationLimits', user.uid)
        const quota = await tx.get(quotaRef)
        const now = Date.now()
        reservationRange(draft, now)
        const day = Math.floor((now + 19800000) / 86400000)
        const count = quota.exists() && quota.data().day === day ? quota.data().count : 0
        const cooldown=developmentMode?2000:60000
        if (count >= (developmentMode?200:20) || (quota.exists() && now - quota.data().lastRequestAt.toMillis() < cooldown)) throw new Error(developmentMode?'Wait two seconds between development bookings; the daily limit is 200.':'Please wait one minute between bookings. The daily limit is 20.')
        const slots=reservationSlots(range)
        for(const slot of slots)if((await tx.get(ref('slotAvailability',lockIdFor(safe.resourceId,slot)))).exists())throw new Error('This slot was just booked. Refresh availability and choose another time.')
        tx.set(bookingRef, { schemaVersion: 2, developmentOnly:safe.developmentOnly, ownerUid: user.uid, ownerEmail: user.email, stationId, chargerId, settingId,
          resourceId: safe.resourceId, ...range, snapshot: terms(station, safe), status: 'confirmed', decisionNote: '', processedBy: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
        for(const slot of slots){
          const id=lockIdFor(safe.resourceId,slot)
          tx.set(ref('reservationLocks',id),{reservationId:requestId,resourceId:safe.resourceId,slotMs:slot})
          tx.set(ref('slotAvailability',id),{resourceId:safe.resourceId,slotMs:slot})
        }
        tx.set(quotaRef, { day, count: count + 1, lastRequestAt: serverTimestamp(), lastReservationId: requestId })
      })
      return requestId
    },
    async listRequests({ ownerUid, status = 'all', cursor = null } = {}) {
      const constraints = []
      if (ownerUid) constraints.push(where('ownerUid', '==', ownerUid))
      if (status !== 'all') constraints.push(where('status', '==', status))
      constraints.push(orderBy('createdAt', 'desc'), limit(50))
      if (cursor) constraints.push(startAfter(cursor))
      const result = await getDocs(query(collection(db, 'reservations'), ...constraints))
      return { records: result.docs.map((d) => ({ ...d.data(), id: d.id })), cursor: result.docs.at(-1) ?? null, hasMore: result.size === 50 }
    },
    async availability(resourceId,date) {
      const start=slotTimestamp(date,'06:00'), end=slotTimestamp(date,'22:00')
      if(!resourceId||start===null||end===null)throw new Error('Choose a valid date and charger.')
      const result=await getDocs(query(collection(db,'slotAvailability'),where('resourceId','==',resourceId),where('slotMs','>=',start),where('slotMs','<',end),orderBy('slotMs','asc'),limit(32)))
      return result.docs.map(d=>d.data().slotMs)
    },
    async reschedule(id,draft,actorUid,note) {
      if(typeof note!=='string'||!note.trim()||note.length>500)throw new Error('Give the customer a reason for the slot change (up to 500 characters).')
      reservationRange(draft)
      await runTransaction(db,async tx=>{
        const target=ref('reservations',id)
        const snapshot=await tx.get(target)
        if(!snapshot.exists())throw new Error('Booking not found.')
        const booking=snapshot.data()
        if(!['confirmed','approved'].includes(booking.status)||!canCancelReservation(booking))throw new Error('Only upcoming confirmed bookings can be rescheduled.')
        const range=reservationRange(draft)
        const oldSlots=reservationSlots(booking), newSlots=reservationSlots(range)
        const added=newSlots.filter(slot=>!oldSlots.includes(slot)), removed=oldSlots.filter(slot=>!newSlots.includes(slot))
        for(const slot of added)if((await tx.get(ref('slotAvailability',lockIdFor(booking.resourceId,slot)))).exists())throw new Error('The replacement slot is occupied. Choose another time.')
        for(const slot of removed){tx.delete(ref('reservationLocks',lockIdFor(booking.resourceId,slot)));tx.delete(ref('slotAvailability',lockIdFor(booking.resourceId,slot)))}
        for(const slot of added){tx.set(ref('reservationLocks',lockIdFor(booking.resourceId,slot)),{reservationId:id,resourceId:booking.resourceId,slotMs:slot});tx.set(ref('slotAvailability',lockIdFor(booking.resourceId,slot)),{resourceId:booking.resourceId,slotMs:slot})}
        tx.update(target,{...range,decisionNote:note.trim(),processedBy:actorUid,updatedAt:serverTimestamp()})
      })
    },
    async setDevelopmentMode(enabled) {
      if(typeof enabled!=='boolean')throw new Error('Choose a valid development-mode setting.')
      await runTransaction(db,async tx=>{tx.set(ref('bookingConfig','public'),{schemaVersion:1,developmentMode:enabled,updatedAt:serverTimestamp()})})
    },
    async processRequest(id, action, actorUid, note = '') {
      if (!['approved', 'rejected', 'cancelled'].includes(action) || typeof note !== 'string' || note.length > 500) throw new Error('Choose a valid booking action and a note of up to 500 characters.')
      if (action === 'rejected' && !note.trim()) throw new Error('Give the customer a reason for rejection.')
      await runTransaction(db, async (tx) => {
        const bookingRef = ref('reservations', id)
        const result = await tx.get(bookingRef)
        if (!result.exists()) throw new Error('Booking request not found.')
        const booking = result.data()
        if (action === 'cancelled' ? !canCancelReservation(booking) : booking.status !== 'pending') throw new Error('This booking changed or its slot has started. Refresh the list.')
        const slots = reservationSlots(booking)
        if (action === 'approved') {
          if (booking.startAtMs <= Date.now()) throw new Error('A past start time cannot be approved.')
          const config = await tx.get(ref('chargerSettings', booking.settingId))
          if (!config.exists()) throw new Error('Charger configuration is missing.')
          const setting = checkSetting(config.data(), booking.stationId, booking.chargerId)
          checkStation(await tx.get(ref('stations', booking.stationId)), booking.chargerId)
          if (booking.resourceId !== setting.resourceId || ['equipmentReference', 'connectorType', 'ratedPowerKw', 'pricePerKwh'].some((key) => booking.snapshot[key] !== setting[key])) throw new Error('The equipment reference or charger terms changed. Reject this request with a reason and ask the customer to resubmit.')
          for (const slot of slots) {
            const lock = await tx.get(ref('reservationLocks', lockIdFor(booking.resourceId, slot)))
            if (lock.exists()) throw new Error('Another approved booking overlaps this slot. Choose a different request or reject it with a reason.')
          }
          for (const slot of slots) {
            tx.set(ref('reservationLocks', lockIdFor(booking.resourceId, slot)), { reservationId: id, resourceId: booking.resourceId, slotMs: slot })
            tx.set(ref('slotAvailability',lockIdFor(booking.resourceId,slot)),{resourceId:booking.resourceId,slotMs:slot})
          }
        } else if (action === 'cancelled' && ['approved','confirmed'].includes(booking.status)) {
          for (const slot of slots) {tx.delete(ref('reservationLocks', lockIdFor(booking.resourceId, slot)));tx.delete(ref('slotAvailability',lockIdFor(booking.resourceId,slot)))}
        }
        tx.update(bookingRef, { status: action, decisionNote: note.trim(), processedBy: actorUid, updatedAt: serverTimestamp() })
      })
    },
    async saveChargerSetting(input, actorUid, expectedRevision = 0) {
      if (typeof actorUid !== 'string' || !actorUid) throw new Error('Sign in with an administrator account before editing chargers.')
      const safe = validateChargerSetting(input)
      const target = ref(safe.developmentOnly?'developmentChargerSettings':'chargerSettings', settingIdFor(safe.stationId, safe.chargerId))
      await runTransaction(db, async (tx) => {
        checkStation(await tx.get(ref('stations', safe.stationId)), safe.chargerId)
        const previous = await tx.get(target)
        const revision = previous.exists() ? previous.data().revision : 0
        if (revision !== expectedRevision) throw new Error('Another admin changed this charger. Refresh station data before saving.')
        if (previous.exists() && previous.data().resourceId && (previous.data().resourceId !== safe.resourceId || previous.data().equipmentReference !== safe.equipmentReference)) throw new Error('The physical equipment reference is permanent. Disable requests and arrange an explicit admin migration before replacing equipment.')
        tx.set(target, { ...safe, schemaVersion: 1, revision: revision + 1, updatedAt: serverTimestamp() })
      })
    },
    async hasAdminRole(uid) {
      const role = await getDoc(ref('adminRoles', uid))
      return role.exists() && role.data().active === true
    },
  }
}

export function bookingError(error) {
  if (error?.code === 'resource-exhausted') return 'The booking service has reached its cloud usage limit. Check My Bookings before retrying later; a booking may already have been saved.'
  if (['permission-denied', 'unauthenticated'].includes(error?.code)) return 'This action is not permitted or the request changed. Refresh your account and bookings, then try again. If it continues, contact the administrator.'
  if (error?.code === 'failed-precondition') return 'The booking service is being prepared. Please retry shortly or contact the administrator.'
  if (['unavailable', 'deadline-exceeded'].includes(error?.code)) return 'The booking service is unavailable. Check My Bookings before retrying; a request may already have been saved.'
  return error?.message || 'The action could not be completed. Refresh and try again.'
}
