import { getDatabase } from './firebaseStations.js'
import { createReservationStore } from './reservationStore.js'
let store
export function getReservationStore() { return store ??= createReservationStore(getDatabase()) }
