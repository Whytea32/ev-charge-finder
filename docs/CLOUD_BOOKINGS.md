# Instant bookings and development schedules

Available slots confirm immediately in this app. Customers do not wait for an admin decision. Admins handle exceptions: reschedule a future booking with a customer-visible reason, cancel it, or edit charger information. Legacy version-1 pending requests remain in the legacy status filters; they are never silently confirmed or deleted.

No charging-provider reservation API or payment is connected. App confirmation cannot guarantee physical equipment access. Development bookings are labelled as test schedules on station details, booking forms and history.

## Development mode

The server-managed bookingConfig/public document controls the mode. Client environment variables cannot bypass it.

All 4,484 connector rows across 4,140 published locations have prepared test schedules in developmentChargerSettings. Normal chargerSettings remain separate, including the two existing configurations. Source stations, quantities, IDs, favourites and old bookings are preserved. A connector group stays a group with unknown individual units. Known connectors on the same source unit share booking capacity.

Test resources use a dev: prefix and developmentOnly=true, equipmentVerified=false. They are not falsely marked operational or verified. Signed-in email/password accounts may test without verifying their address. Admins always need verified email, the custom admin claim and an active server-managed role.

The admin panel has a confirmed mode switch. Turning it off blocks new test bookings and restores the normal settings; it never promotes test settings into verified equipment or deletes history. Existing test bookings remain accessible for cancellation. Normal booking requires verified customer email and enabled, operational, verified equipment.

Development quota: one new booking per two seconds, 200 per IST day. Normal quota: one per minute, 20 per IST day. Occupied and past intervals remain blocked; opening all schedules does not erase bookings.

## Accounts and routes

The account page offers email/password sign-in, Create account, reset, verification and optional Google sign-in. Any valid email provider can be used. Signup creates an app account, not a new email mailbox. Test addresses work in development; a working mailbox is needed for verification and recovery.

Firebase Authentication handles passwords, with at least eight characters enforced by the project. Passwords are never saved in Firestore, booking snapshots, app logs or application localStorage. Google users can add password sign-in to the same account; Firebase may require a recent sign-in. Verification and reset emails are user-initiated, and reset responses do not disclose whether an address has an account. After verification or an admin grant, choose Refresh access.

| Route | Purpose |
| --- | --- |
| /account | Email/password signup/login, optional Google, verification and recovery |
| /reserve?station=...&charger=... | Availability and immediate confirmation |
| /bookings | Private history, cancellation and pagination |
| /admin | Bookings, exceptional rescheduling/cancellation, charger settings and mode |
| /demo-bookings | Preserved browser-only demo history |
| /booking | Retained guarded legacy demo route |

## Availability and transactions

All times, dates and quotas use Asia/Kolkata. The window is today through the next six calendar days, with app booking hours 06:00–22:00, half-hour starts and 30/60/90/120-minute durations. These hours do not assert actual station opening hours.

The form loads occupied intervals and disables unavailable starts. It refreshes while visible, on focus and on demand. Confirmation rechecks mode, displayed terms, occupancy, future time and quota in a Firestore transaction. A version-2 confirmed reservation, all private half-hour locks, public availability and quota update commit together. Concurrent overlapping bookings cannot both succeed; adjacency works. Form-session booking IDs make retries idempotent.

Public slotAvailability documents contain only resourceId and slotMs, never customer UID/email or booking ID. Private reservationLocks bind intervals to reservations. Rules require complete locks and matching public intervals in the same atomic write. Forged confirmations, orphan intervals, partial releases and lock overwrites are rejected.

Cancellation deletes both lock sets atomically. Admin rescheduling preserves intersecting intervals, checks added intervals, releases removed intervals and records the replacement window/reason in one transaction. Customers cannot edit their own times. The original equipment/price snapshot remains unchanged.

If mode, equipment, power, connector or tariff changes while a form is open, the client requires a charger refresh rather than silently booking the new configuration.

## Data and security

Station source documents remain read-only to all browser clients, including admins. Safe adapters overlay separately stored settings for discovery, filters, details and calculator. Malformed or missing settings never enable booking.

Private collections are reservations, reservationLocks, reservationLimits and adminRoles. Owners read only their history; active verified admins can review records. Role records cannot be written by clients. Disabling the active role blocks cached admin tokens immediately.

History pages 50 records through owner/status and creation-time indexes. Public availability queries return at most 32 half-hour intervals per date/resource. Initial discovery reads normal settings and booking mode only. Development settings load for the selected station, with booking/editor controls guarded until they arrive. Settings and explicit cloud station refreshes use document-ID cursor pages of 500. Each collection has a guarded total: 10,000 stations or 20,000 settings. Incomplete pages never replace the last-good catalogue; individual query limits remain bounded by the rules.

The setup tool transactionally backfills public availability for valid future legacy locks. It does not reset, approve or cancel existing bookings.

## Setup

Existing public Firebase web configuration is reused. Google Application Default Credentials and provider secrets stay outside the repository.

    npm run auth:email
    npm run auth:email -- --apply
    npm run bookings:development
    npm run bookings:development -- --apply
    firebase deploy --only firestore:rules,firestore:indexes --project voltgrid-82e86

Without --apply these setup scripts are read-only. Email setup preserves Google and stronger existing password constraints. Schedule setup creates missing development settings, preserves existing edits and normal settings, and enables the mode after preparation succeeds. It repairs only untouched revision-1 generated Other connector labels when all other generated fields still match; source combination and light-EV labels are retained. Existing booking snapshots remain unchanged. It does not reset occupied slots.

Admin grants/revocations use the trusted admin:role script, with an existing enabled/verified account:

    npm run admin:role -- --project voltgrid-82e86 --email <verified-email> --grant
    npm run admin:role -- --project voltgrid-82e86 --email <verified-email> --grant --apply
    npm run admin:role -- --project voltgrid-82e86 --email <verified-email> --revoke --apply

The script never creates users or marks emails verified. It preserves unrelated claims and omits credential-bearing SDK diagnostics. Frontend publication is separate from Firebase configuration/rule deployment.

## Validation

    npm test
    npm run lint
    npm run build
    npm run test:rules
    npm run test:database

Database tests run only against localhost demo-voltgrid. They reset that disposable Firestore namespace, round-trip all 4,140 stations and run rule/auth tests sequentially. Auth integration uses randomized emulator-only accounts. For interactive testing, start npm run emulators, seed the local database, then use npm run dev:emulator.

Browser automation is unavailable in this session. Manual acceptance:

1. Create a non-Google email/password account. Test mismatch/weak-password errors, sign-out and password login. Test Google as an alternative and adding a password to an existing Google account.
2. Open a station, choose Book test slot and book a future available window. Expect immediate Confirmed in app, with the development notice and no pending approval.
3. Try the same interval from another account. Race two tabs: exactly one overlapping booking should confirm. Adjacent intervals and different resources should work.
4. As admin, Change slot with a reason. Check old availability clears, new availability blocks, the customer sees the new window/note, and a collision leaves the original booking unchanged. Test partial overlap, a 120-minute move and cancellation.
5. Turn development off. New test bookings stop, unverified accounts cannot book normal equipment, old test history/cancellation remains accessible, and original normal settings return. Re-enable development to continue testing.
6. Change mode or terms while a form is open. Confirm the old form requires a refresh. Test offline/retry, account switching, sign-out during a request, expired dates and unavailable starts.
7. At 320/390/768 px and desktop, check keyboard focus, account menu, password autocomplete, selects, confirmations and scrolling. Check discovery, route planning, calculator, comparison, favourites and demo history.

No physical availability feed, provider reservation, payment/refund, automatic booking email/SMS or complete action-event audit stream is provided. Public launch still needs operator participation, retention policy, monitoring/App Check, anti-abuse planning and broader browser/device testing.
