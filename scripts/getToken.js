// scripts/get-token.js
// Run this ONCE to get your refresh token, then never again.
// This script is NOT part of the Witness app — it's a setup helper.

const { google } = require('googleapis');
const fs = require('fs');          // fs = file system — built into Node, no npm install needed
const readline = require('readline'); // readline = read input from terminal, also built-in

// Read your credentials.json file
// fs.readFileSync() reads a file synchronously (blocking) — fine for a setup script
// JSON.parse() converts the JSON string into a JavaScript object
const credentials = JSON.parse(fs.readFileSync('credentials.json', 'utf8'));

// credentials.json has a "installed" key because we chose "Desktop app" type
// Destructure to get the 3 values we need
const { client_id, client_secret, redirect_uris } = credentials.installed;

// Create an OAuth2 client — this is the object that manages the entire OAuth flow
// It knows your app's identity (client_id + client_secret)
// and where to send users after they approve (redirect_uris[0])
const oAuth2Client = new google.auth.OAuth2(
  client_id,       // proves to Google which app this is
  client_secret,   // proves the request is really from your app (secret)
  redirect_uris[0] // where to send user after approval ('urn:ietf:wg:oauth:2.0:oob' for desktop)
);

// Define the SCOPES — what permissions we're requesting
// We only request read-only calendar access (calendar.readonly)
// NOT 'calendar' (which would allow creating/deleting events)
// Principle of least privilege: request only what you need
const SCOPES = ['https://www.googleapis.com/auth/calendar.readonly'];

// Generate the URL the user needs to visit to approve access
// oAuth2Client.generateAuthUrl() constructs the full Google OAuth URL with:
//   - your client_id embedded
//   - the scopes you're requesting
//   - access_type: 'offline' — CRITICAL: this is what makes Google give you a refresh_token
//     Without 'offline', Google only gives an access_token (expires in 1hr, no auto-renewal)
//     With 'offline', Google also gives a refresh_token (permanent, used to get new access tokens)
const authUrl = oAuth2Client.generateAuthUrl({
  access_type: 'offline',  // MUST be 'offline' to get a refresh_token
  scope: SCOPES,
});

console.log('Authorize Witness by visiting this URL:\n', authUrl);
console.log('\nAfter approving, copy the code shown and paste it below.\n');

// Create a readline interface to read input from your terminal
// process.stdin = your keyboard input
// process.stdout = your terminal output
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Ask you to paste the auth code
// rl.question() prompts the user and calls the callback with their answer
rl.question('Paste the code here: ', async (code) => {
  rl.close(); // close the readline interface — we don't need it anymore

  // Exchange the auth code for tokens
  // oAuth2Client.getToken() makes a POST request to Google's token endpoint
  // Google verifies: the code is valid + it matches your client_id + client_secret
  // Returns: { access_token, refresh_token, expiry_date, token_type }
  // Destructure to get just the tokens object
  const { tokens } = await oAuth2Client.getToken(code);

  console.log('\n✓ Success! Add these to your .env file:\n');
  console.log(`GOOGLE_CLIENT_ID=${client_id}`);
  console.log(`GOOGLE_CLIENT_SECRET=${client_secret}`);
  console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
  console.log('\nThe refresh_token is permanent. Store it safely in .env.');
});