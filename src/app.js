require('dotenv').config();
const {App} = require('@slack/bolt');
const db = require('./db');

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

(async () => {
  await app.start();
  console.log('⚡ Witness is running');
})();
