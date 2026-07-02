// src/mcp/calendar.js
// This module is Witness's connection to Google Calendar.
// It exports two functions: getAuthClient() and getEventDetails()
// Everything else in Witness calls these — they never talk to Google directly.

require('dotenv').config();
const { google } = require('googleapis');

// ── AUTH CLIENT ──────────────────────────────────────────────────────
// This function creates and returns a configured OAuth2 client.
// We call it a "function" rather than creating the client once at the top
// because if .env hasn't loaded yet when the module loads, process.env
// would be empty. Functions only run when called — guaranteed .env is ready.
function getAuthClient() {
  // new google.auth.OAuth2() creates the credential manager object.
  // Three arguments:
  //   1. client_id     — proves to Google which app this is
  //   2. client_secret — proves this request really came from your app
  //   3. redirect_uri  — where to send users after OAuth (not used after initial setup)
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    'urn:ietf:wg:oauth:2.0:oob' // desktop app redirect — same as what we used in get-token.js
  );

  // setCredentials() loads your stored tokens into the auth object.
  // This is what makes the auth object "live" — it now knows how to:
  //   1. Use the access_token for immediate API calls
  //   2. Use the refresh_token to get a new access_token when needed
  // { refresh_token: ... } is all we need to provide.
  // The googleapis library handles getting/refreshing access_tokens automatically.
  auth.setCredentials({
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN
  });

  // Return the configured auth object so callers can pass it to API functions
  return auth;
}

// ── GET EVENT DETAILS ────────────────────────────────────────────────
// Given a calendar event ID, returns everything Witness needs about that event:
//   - title (what the meeting was called)
//   - attendees (who was there, with their names and emails)
//   - duration in minutes (to calculate cost)
//   - whether it's an actual meeting (not an all-day event or reminder)
//
// 'async' because all Google API calls are network requests — they take time.
// We must await them rather than blocking the entire app.
async function getEventDetails(eventId) {
  const auth = getAuthClient();

  // google.calendar() creates a Calendar API client.
  // version: 'v3' — Google Calendar is on version 3 of its API.
  //   (v1 and v2 were older, with different endpoints and response formats.
  //   Always use the latest stable version unless you have a specific reason not to.)
  // auth — the credential manager we just created. Every request made through
  //   this client automatically includes the right Authorization header.
  const calendar = google.calendar({ version: 'v3', auth });

  // calendar.events.get() calls:
  // GET https://www.googleapis.com/calendar/v3/calendars/{calendarId}/events/{eventId}
  //
  // calendarId: 'primary' means the user's main calendar (not a secondary or shared one).
  //   Every Google account has a 'primary' calendar. Using 'primary' is simpler than
  //   using the actual calendar ID (which looks like an email address).
  //
  // eventId: the unique identifier for this specific event.
  //   Looks like: '7ac4m2j3b9o1s5h8k6l0n_20240315T140000Z'
  //
  // Destructuring: const { data } — the API returns { data: {...}, status: 200, headers: {...} }
  //   We only need the data. Destructuring pulls it out cleanly.
  const { data } = await calendar.events.get({
    calendarId: 'primary',
    eventId: eventId
  });

  // GUARD CLAUSE: skip all-day events.
  // All-day events don't have a dateTime — they have just a 'date' property.
  // You can't calculate meeting cost for a "holiday" or "out of office" event.
  // If it's all-day (no start.dateTime), return null to signal "skip this."
  // The caller checks for null and exits gracefully.
  if (!data.start.dateTime) {
    return null; // all-day event — no time-based cost can be calculated
  }

  // Calculate duration in minutes.
  // data.start.dateTime and data.end.dateTime are ISO 8601 strings:
  //   "2024-03-15T14:00:00+00:00"
  // new Date(string) converts them to JavaScript Date objects.
  // Subtracting two Date objects gives the difference in milliseconds.
  // Divide by 60000 (60 seconds × 1000 milliseconds) to get minutes.
  const startTime = new Date(data.start.dateTime);
  const endTime = new Date(data.end.dateTime);
  const durationMinutes = (endTime - startTime) / 60000;

  // Build and return the structured object Witness needs.
  // We extract only what matters — not the raw Google response (which has 50+ fields).
  // attendees: data.attendees is an array of attendee objects.
  //   Each has: email, displayName, responseStatus ('accepted'/'declined'/'tentative')
  //   We filter to only 'accepted' — people who confirmed they attended.
  //   || [] means "if data.attendees is undefined (no attendees), use an empty array"
  //   without this, .filter() would throw an error on undefined
  return {
    id: data.id,
    title: data.summary || 'Untitled Meeting', // summary = meeting title in Google Calendar
    attendees: (data.attendees || []).filter(a => a.responseStatus === 'accepted'),
    durationMinutes,
    startTime: data.start.dateTime,
    endTime: data.end.dateTime,
    conferenceLink: data.hangoutLink || null // Google Meet link if it exists
  };
}

// Export both functions so other files can import them with:
// const { getEventDetails } = require('./mcp/calendar')
module.exports = { getAuthClient, getEventDetails };