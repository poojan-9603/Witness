require('dotenv').config();
const Database = require('better-sqlite3');

const db = new Database(process.env.Database_PATH || 'witness.db');

db.exec(`
    CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT,
    cost REAL,
    attendee_count INTEGER,
    duration_minutes INTEGER,
    channel_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id TEXT,
    text TEXT,
    owner TEXT,
    status TEXT DEFAULT 'open',
    relayed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    phone TEXT UNIQUE,
    language TEXT DEFAULT 'en',
    registered_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS acknowledgements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_phone TEXT,
    decision_id INTEGER,
    acknowledged_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  `);

console.log('✓ Database ready');
module.exports = db;