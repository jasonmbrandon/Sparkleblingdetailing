# n8n fixes for Sparkle & Bling bookings

The previous Railway n8n host is dead (HTTP 502). The live n8n is `https://n8n-production-ddb8295a.up.railway.app`. That instance does not have the Sparkle workflows yet. Import them from `n8n/`. Credentials are intentionally blank: re-select them after import.

The website and the Vercel agent read one base URL. The browser uses `assets/n8n-config.js`. The API uses `N8N_BASE_URL`, with `SB_N8N_BASE` accepted as the older name. Both default to `https://n8n-production-ddb8295a.up.railway.app`.

## Why Joe was not notified

A website booking can look successful to the customer and still never reach Joe.

1. **Owner email was never sent.** In Booking Engine, `ownerEmail` defaults to blank. The Settings tab of `Sparkle & Bling – Bookings` has no saved `rules` row, so every booking built `notifications.owner = null`. Booking API only emails addresses that exist. The customer could still see “You’re booked.”
2. **Lead Intake never emails Joe.** The Email Owner node is disabled and still pointed at `OWNER_EMAIL@example.com`. Quote forms, voucher funnels, and the booking form’s fallback all use Lead Intake. Those requests only went to the sheet.
3. **Sheet writes fail quietly.** Log Booking, Log Request, and Log Lead were set to continue after an error. The known “Forbidden” error means the Google Sheets credential cannot edit the sheet. The Leads tab currently contains only the header row, and the file was last modified on 28 Oct 2026. A failed log still returned success to the website.
4. **New bookings were written to the wrong calendar.** Booking Engine reads and creates events on `primary`. Admin API cancels and reschedules on the shared calendar `Sparkle & Bling Bookings`. Joe’s own calendar is `sparkleandblingautodetail@gmail.com`. A job can exist on one calendar and be invisible on the one Joe opens. The only website booking found during this investigation is a 4 Nov 2026 test on `Sparkle & Bling Bookings`. Joe’s calendar had no events.
5. **The website treated a failed save as success.** The booking form shows “Request sent” even when the lead webhook fails. Lead Intake also answered `{ "ok": true }` after a failed sheet write.
6. **n8n itself was down** during this check, so new bookings, leads, and owner emails could not run at all.

The chat bug is separate: the first Chat Agent message works and later messages in the same session fail after the Gemini model switch. Simple Memory used `$('Normalize').item.json.sessionId`. That paired-item lookup is unreliable on later turns. The live site chat currently calls `/api/agent`, but the n8n chat webhook is still what the Admin health check and Test Lab can call.

## Google sharing Joe and Jason must do

Do these in the Google account that the n8n Google credentials use. The calendar share already seen in Gmail was from Joe (`joseph soto`, `sparkleandblingautodetail@gmail.com`) to Business Brainwave.

1. Open the spreadsheet `Sparkle & Bling – Bookings` (`1AvfHpoLhI8M5qtEsufRDqIqOWvjtR66hdcq8t2UM_dw`). Share it as **Editor** with the Google account used by the n8n Google Sheets credential. A Viewer share causes the Forbidden error on Log Booking.
2. Confirm the tabs are named exactly `Leads` and `Settings`.
3. In Google Calendar, Joe shares `sparkleandblingautodetail@gmail.com` with that same Google account, permission **Make changes to events**.
4. In Admin Hub → Settings, set **Owner email** to the inbox Joe actually reads. The corrected workflows also fall back to `sparkleandblingautodetail@gmail.com` if that field is blank.
5. On Joe’s phone, turn on notifications for new events on that calendar.

## Import order

1. Import into the new n8n at `https://n8n-production-ddb8295a.up.railway.app`. Confirm `https://n8n-production-ddb8295a.up.railway.app/healthz` returns ok.
2. In that n8n, import in this order. These workflows are not there yet, so create them from the files rather than looking for an existing copy:
   - `n8n/1-booking-engine.json`
   - `n8n/5-booking-api.json`
   - `n8n/3-lead-intake.json`
   - `n8n/4-admin-api.json`
   - `n8n/2-chat-agent.json`
3. After each import, open every Google Sheets, Google Calendar, Gmail, and Gemini node and select the existing credential. The JSON does not include credentials.
4. In Booking API, Lead Intake, Chat Agent, and Admin API, set each Execute Workflow / tool node to the imported **Sparkle – Booking Engine**. The export still contains the old workflow id `1Q9hbdVsv82ipTyq`. If n8n assigns a new id, paste the new id.
5. Activate Booking Engine first, then Booking API, Lead Intake, Admin API, and Chat Agent.
6. Leave Daily Reminders, Daily Marketing, and Marketing API as they are, but re-save their Google Sheets nodes after the sheet is shared. Those workflows cannot see bookings that never landed in the Leads tab.

## What each corrected workflow changes

### 1. Booking Engine
- Reads and writes Joe’s calendar `sparkleandblingautodetail@gmail.com`, not `primary`.
- Loads Settings when the header is `key` or `Key`.
- Defaults owner email to Joe’s address.
- Always prepares an owner notification.
- Returns `status: confirmed` only when Create Calendar Event returns an event id.
- A second submit with the same idempotency key returns the existing event instead of creating another one.

### 5. Booking API
- Passes `idempotencyKey` through to the engine.
- Emails the customer and Joe before answering the website.
- Answers `confirmed` only when `eventId` is present.
- If the engine fails, emails Joe and returns HTTP 502. The website must not show the booking as confirmed.

### 3. Lead Intake
- Turns Email Owner on and sends it to `sparkleandblingautodetail@gmail.com`.
- If the sheet write fails, emails Joe and returns HTTP 502 instead of `{ "ok": true }`.
- If the sheet write works but the owner email fails, returns HTTP 502 so the website can send the fallback alert.

### 4. Admin API
- Cancel and reschedule now use Joe’s calendar, the same calendar Booking Engine writes to.
- Re-select the Booking Engine workflow id after import.

### 2. Chat Agent
- Memory session key is `$('Normalize').first().json.sessionId`.
- The website’s prior messages are copied into the prompt, so a later turn still has context if memory fails.
- The agent still must not tell the customer a job is booked. Only the booking form does that.

## Website behavior after this change

- “You’re booked” requires `status: "confirmed"` and a calendar `eventId`.
- “Request sent” requires the lead webhook to succeed.
- If either call fails, the page calls `/api/owner-alert`, which emails Joe when `RESEND_API_KEY` is set in Vercel.
- A double tap reuses one idempotency key.

## Vercel environment variables

Names only:

- `ANTHROPIC_API_KEY` (already required by the site chat)
- `GOOGLE_SERVICE_ACCOUNT_JSON` (owner assistant calendar access)
- `SB_CALENDAR_ID` (optional; defaults to Joe’s calendar)
- `N8N_BASE_URL` (optional; defaults to `https://n8n-production-ddb8295a.up.railway.app`)
- `SB_N8N_BASE` (optional older name for the same host)
- `RESEND_API_KEY` (fallback email when n8n fails)
- `SB_OWNER_EMAIL` (optional; defaults to Joe’s address)
- `SB_ALERT_FROM` (optional verified Resend sender)

The Resend sender domain must be verified before fallback email can leave Vercel. n8n Gmail is the primary owner alert once the workflows above are imported.

## Manual test

1. Confirm `https://n8n-production-ddb8295a.up.railway.app/healthz` responds, and that the imported workflows are active. Until they are imported, the production webhook URLs return 404.
2. On the site, book a test slot with the admin Test Lab or a clearly marked test name. The page must not say “You’re booked” unless the response includes `eventId`.
3. Confirm the event is on Joe’s calendar `sparkleandblingautodetail@gmail.com`.
4. Confirm Joe receives the new-booking email.
5. Confirm one row appears in the Leads tab.
6. Tap Confirm twice quickly. Only one calendar event should exist.
7. Submit a Henderson quote. Joe should get the lead email, and the page should show an error if the webhook fails.
8. In Chat Agent, send two messages in one session. The second reply must succeed.

## If Log Booking still says Forbidden

The Sheets credential is signed in as a Google user who cannot edit the spreadsheet. Share the file with that exact account as Editor, then execute Log Booking once by hand. Do not leave the node on “continue on fail” without an owner email: that is what hid the missed booking.
