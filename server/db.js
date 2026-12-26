'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { hashPassword } = require('./auth');

function createDatabase(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  migrate(db);
  seedDefaults(db);

  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK(role IN ('fan', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      short_title TEXT NOT NULL,
      venue TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'T10',
      overs_per_innings INTEGER NOT NULL DEFAULT 10,
      team_a TEXT NOT NULL,
      team_a_short TEXT NOT NULL,
      team_b TEXT NOT NULL,
      team_b_short TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      current_cycle INTEGER NOT NULL DEFAULT 1,
      last_seq INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      cycle INTEGER NOT NULL DEFAULT 1,
      innings INTEGER NOT NULL,
      over INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      legal_ball INTEGER NOT NULL DEFAULT 1,
      batsman TEXT NOT NULL,
      non_striker TEXT NOT NULL,
      next_striker TEXT NOT NULL,
      next_non_striker TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      extra_runs INTEGER NOT NULL DEFAULT 0,
      total_runs INTEGER NOT NULL DEFAULT 0,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      wicket_type TEXT,
      dismissed_batter TEXT,
      fielder TEXT,
      label TEXT NOT NULL,
      commentary TEXT,
      commentary_source TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, seq),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
    CREATE INDEX IF NOT EXISTS idx_balls_match_cycle ON balls(match_id, cycle, innings, over);

    CREATE TABLE IF NOT EXISTS predictions (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL DEFAULT 1,
      user_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      over INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK(bucket IN ('0-5', '6-10', '11+')),
      actual_runs INTEGER,
      actual_bucket TEXT,
      points INTEGER,
      scored_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, cycle, user_id, innings, over),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_pred_match_over ON predictions(match_id, cycle, innings, over);
    CREATE INDEX IF NOT EXISTS idx_pred_user ON predictions(match_id, user_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL DEFAULT 'fan',
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chat_match_time ON chat_messages(match_id, created_at);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      summary TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, cycle, innings),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );
  `);
}

function seedDefaults(db) {
  const now = new Date().toISOString();

  // Seed admin account
  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(config.adminEmail);
  if (!existingAdmin) {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-admin',
      config.adminEmail,
      hashPassword(config.adminPassword),
      config.adminName,
      'admin',
      now
    );
  }

  // Seed friendly demo fans for a lively leaderboard & chat
  const demoFans = [
    { id: 'usr-fan-arjun', email: 'arjun@krikbuzz.live', name: 'Arjun Mehta' },
    { id: 'usr-fan-priya', email: 'priya@krikbuzz.live', name: 'Priya Sharma' },
    { id: 'usr-fan-kabir', email: 'kabir@krikbuzz.live', name: 'Kabir Verma' },
    { id: 'usr-fan-ananya', email: 'ananya@krikbuzz.live', name: 'Ananya Iyer' },
  ];
  const insertFan = db.prepare(
    'INSERT OR IGNORE INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const fan of demoFans) {
    insertFan.run(fan.id, fan.email, hashPassword('FanPass@123'), fan.name, 'fan', now);
  }

  // Seed always-live demo match with id `demo`
  db.prepare(
    `INSERT OR IGNORE INTO matches
      (id, title, short_title, venue, format, overs_per_innings, team_a, team_a_short, team_b, team_b_short, status, current_cycle, last_seq, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'demo',
    'India vs Australia · Live T10 Thriller',
    'IND vs AUS',
    'Wankhede Stadium, Mumbai',
    'T10',
    10,
    'India',
    'IND',
    'Australia',
    'AUS',
    'live',
    1,
    0,
    now
  );

  // Seed a welcoming chat message if empty
  const chatCount = db
    .prepare('SELECT COUNT(*) AS c FROM chat_messages WHERE match_id = ?')
    .get('demo').c;
  if (chatCount === 0) {
    const insertChat = db.prepare(
      'INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertChat.run(
      crypto.randomUUID(),
      'demo',
      'usr-admin',
      'Match Admin',
      'admin',
      'Welcome to Krikbuzz Live! Predict the next over runs bucket and drop your takes in chat.',
      new Date(Date.now() - 45000).toISOString()
    );
    insertChat.run(
      crypto.randomUUID(),
      'demo',
      'usr-fan-priya',
      'Priya Sharma',
      'fan',
      'Wankhede pitch looks like a belter tonight! Calling 11+ on the next over.',
      new Date(Date.now() - 25000).toISOString()
    );
    insertChat.run(
      crypto.randomUUID(),
      'demo',
      'usr-fan-arjun',
      'Arjun Mehta',
      'fan',
      'Going safe with 6-10, Bumrah and Starc bowling tight lines early.',
      new Date(Date.now() - 12000).toISOString()
    );
  }
}

function mapBallRow(row) {
  if (!row) return null;
  return {
    seq: row.seq,
    matchId: row.match_id,
    cycle: row.cycle,
    innings: row.innings,
    over: row.over,
    ballInOver: row.ball_in_over,
    legalBall: Boolean(row.legal_ball),
    batsman: row.batsman,
    nonStriker: row.non_striker,
    nextStriker: row.next_striker,
    nextNonStriker: row.next_non_striker,
    bowler: row.bowler,
    runs: row.runs,
    extraType: row.extra_type || null,
    extraRuns: row.extra_runs || 0,
    totalRuns: row.total_runs,
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type || null,
    dismissedBatter: row.dismissed_batter || null,
    fielder: row.fielder || null,
    label: row.label,
    commentary: row.commentary || null,
    commentarySource: row.commentary_source || null,
    createdAt: row.created_at,
  };
}

function mapMatchRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    shortTitle: row.short_title,
    venue: row.venue,
    format: row.format,
    oversPerInnings: row.overs_per_innings,
    teamA: row.team_a,
    teamAShort: row.team_a_short,
    teamB: row.team_b,
    teamBShort: row.team_b_short,
    status: row.status,
    currentCycle: row.current_cycle,
    lastSeq: row.last_seq,
    createdAt: row.created_at,
  };
}

module.exports = {
  createDatabase,
  mapBallRow,
  mapMatchRow,
};
