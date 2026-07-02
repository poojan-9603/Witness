require('dotenv').config();
const {App} = require('@slack/bolt');
const db = require('./db');
const { getEventDetails } = require('./mcp/calendar');
const { calculateMeetingCost } = require('./engine/costCalc');

const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    socketMode: true,
    appToken: process.env.SLACK_APP_TOKEN
})


app.command('/witness', async({ ack, command, respond }) => {
    await ack();

    await respond({
        response_type: 'in_channel',
        blocks: [
            {
                type: 'section',
                text: {
                    type: 'mrkdwn',
                    text: `:eyes: *Witness is watching.*\n_Every decision tracked, costed, and relayed._`
                }
            },
            {
                type: 'divider',
            },
            {
                type:'section',
                text: {
                    type: 'mrkdwn',
                    text: `*Commands:*\n• \`/witness\` — this menu\n• \`/witness-relay\` — send decisions via SMS\n• \`/witness-register [name] [phone] [lang]\` — add a frontline worker\n\n_Requested by <@${command.user_id}>_`
                }
            }
        ]
    });
});

app.event('app_home_opened', async ({ event, client }) => {
  await client.views.publish({
    user_id: event.user,  // render for the specific user who opened Home
    view: {
      type: 'home',
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: '👁 Witness', emoji: true } },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*Your Time Equity dashboard is initialising.*\n\nWitness tracks what meetings cost, what they decide, and whether those decisions reach the people executing them.\n\nRun a meeting with a linked Slack channel — your first Eulogy appears here.'
          }
        },
        { type: 'divider' },
        { type: 'section', text: { type: 'mrkdwn', text: '*Time Equity Score*\n`-- / 100`\n_No meetings tracked yet._' } }
      ]
    }
  });
});








// ── TEST COMMAND: /witness-test [eventId] ───────────────────────────
// Usage: /witness-test 7ac4m2j3b9o1_20240315T140000Z
//
// This is a development tool — lets you test the calendar + cost pipeline
// with a real event ID without waiting for a calendar webhook.
// You'll remove or restrict this command before the hackathon submission.
app.command('/witness-test', async ({ command, ack, respond }) => {
  await ack(); // always ack first — within 3 seconds

  // command.text = everything the user typed after /witness-test
  // .trim() removes leading/trailing whitespace
  // If user typed "/witness-test   abc123  ", .trim() gives "abc123"
  const eventId = command.text.trim();

  // Guard: no event ID provided
  if (!eventId) {
    await respond('Usage: `/witness-test [eventId]`\nGet an event ID by running the helper script.');
    return; // early return — stop execution here
  }

  // try/catch — the essential error handling pattern for async operations.
  // Any await that fails throws an error. Without try/catch, that error
  // crashes the handler silently and Slack gets no response.
  // try: run this code. catch: if anything throws, run THIS code instead.
  try {
    // Fetch event details from Google Calendar
    // getEventDetails() does: auth → API call → parse response → return structured object
    // await: wait for the network request to complete before moving to the next line
    const eventDetails = await getEventDetails(eventId);

    // Guard: all-day event (getEventDetails returns null for these)
    if (!eventDetails) {
      await respond('That event is an all-day event — no cost can be calculated.');
      return;
    }

    // Calculate the cost using our cost engine
    // No API call here — pure calculation, no await needed
    const costData = calculateMeetingCost(
      eventDetails.attendees,
      eventDetails.durationMinutes
    );

    // Format cost as currency: 1840 → "$1,840"
    // toLocaleString() formats numbers according to locale conventions
    // 'en-US' + style:currency + currency:USD = "$1,840.00"
    // minimumFractionDigits:0 removes the .00 → "$1,840"
    const formatted = costData.totalCost.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0
    });

    // Build the attendee list as a formatted string for Slack
    // Array.map() transforms each attendee to a Slack-formatted line
    // Array.join('\n') combines them into one string with newlines between
    const attendeeLines = costData.breakdown.map(p =>
      `• ${p.displayName || p.email} (${p.seniority}) — $${p.hourlyRate}/hr`
    ).join('\n');

    // Respond with a Block Kit message showing the results
    // Template literals (backtick strings) allow ${variable} interpolation
    // and multi-line strings without concatenation
    await respond({
      response_type: 'ephemeral', // only visible to the person who typed the command
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*👁 Witness Test — ${eventDetails.title}*\n*Cost: ${formatted}* · ${costData.attendeeCount} people · ${eventDetails.durationMinutes} min`
          }
        },
        { type: 'divider' },
        {
          type: 'section',
          text: { type: 'mrkdwn', text: `*Attendees (inferred seniority):*\n${attendeeLines}` }
        }
      ]
    });

  } catch (error) {
    // error.message contains what went wrong (e.g. "Not Found" if invalid event ID)
    // Always log errors server-side for debugging, then return a friendly message to the user
    // Never expose raw error messages to users — they contain internal details
    console.error('Calendar test failed:', error.message);
    await respond(`Something went wrong: ${error.message}\nCheck the terminal for details.`);
  }
});












(async () => {
  await app.start();
  console.log('⚡ Witness is running');
})();
