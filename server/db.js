'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { hashPassword } = require('./auth');
const { MATCH_FIXTURES, TEAMS, VENUES } = require('./teams');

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

    CREATE TABLE IF NOT EXISTS match_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      title TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_a_short TEXT NOT NULL,
      team_b TEXT NOT NULL,
      team_b_short TEXT NOT NULL,
      score_a TEXT NOT NULL,
      score_b TEXT NOT NULL,
      result TEXT NOT NULL,
      format TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      UNIQUE(match_id, cycle),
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

  // Seed ALL 9 live matches (Men's, Women's, IPL, BBL, SA20, ODI, Test)
  const insertMatch = db.prepare(
    `INSERT OR IGNORE INTO matches
      (id, title, short_title, venue, format, overs_per_innings, team_a, team_a_short, team_b, team_b_short, status, current_cycle, last_seq, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const fx of MATCH_FIXTURES) {
    const teamA = TEAMS[fx.teamACode];
    const teamB = TEAMS[fx.teamBCode];
    const venue = VENUES[fx.venueKey];
    insertMatch.run(
      fx.id,
      fx.title,
      fx.shortTitle,
      `${venue.name}, ${venue.city.replace(/\s*[\u{1F1E6}-\u{1F1FF}]{2}/gu, '').replace(/\s*🏴.*$/u, '').trim()}`,
      fx.format,
      fx.oversPerInnings,
      teamA.name,
      teamA.shortName,
      teamB.name,
      teamB.shortName,
      'live',
      1,
      0,
      now
    );
  }

  // Seed friendly recent match results archive
  const resCount = db.prepare('SELECT COUNT(*) AS c FROM match_results').get().c;
  if (resCount === 0) {
    const insRes = db.prepare(
      `INSERT OR IGNORE INTO match_results
        (match_id, cycle, title, team_a, team_a_short, team_b, team_b_short, score_a, score_b, result, format, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insRes.run('demo', 0, 'India vs Australia', 'India', 'IND', 'Australia', 'AUS', '104/3 (10.0)', '98/6 (10.0)', 'India won by 6 runs', 'T20I', new Date(Date.now() - 3600000 * 3).toISOString());
    insRes.run('ipl-mi-csk', 0, 'Mumbai Indians vs Chennai Super Kings', 'Mumbai Indians', 'MI', 'Chennai Super Kings', 'CSK', '96/4 (10.0)', '99/5 (9.3)', 'Chennai Super Kings won by 5 wickets', 'IPL', new Date(Date.now() - 3600000 * 6).toISOString());
    insRes.run('ind-w-aus-w', 0, 'India Women vs Australia Women', 'India Women', 'IND-W', 'Australia Women', 'AUS-W', '88/2 (10.0)', '82/5 (10.0)', 'India Women won by 6 runs', 'WT20I', new Date(Date.now() - 3600000 * 9).toISOString());
  }

  // Seed welcoming chat messages across top matches
  const chatSeeds = [
    { matchId: 'demo', userId: 'usr-admin', name: 'Match Admin', role: 'admin', text: 'Welcome to Krikbuzz Live! Switch between 9 live matches at the top, predict overs, and test Ask the Match.' },
    { matchId: 'demo', userId: 'usr-fan-priya', name: 'Priya Sharma', role: 'fan', text: 'Wankhede pitch looks like a belter tonight! Calling 11+ on the next over.' },
    { matchId: 'demo', userId: 'usr-fan-arjun', name: 'Arjun Mehta', role: 'fan', text: 'Going safe with 6-10, Bumrah and Starc bowling tight lines early.' },
    { matchId: 'ipl-mi-csk', userId: 'usr-fan-kabir', name: 'Kabir Verma', role: 'fan', text: 'MI vs CSK El Clásico energy is unreal! Wankhede is roaring!' },
    { matchId: 'ind-w-aus-w', userId: 'usr-fan-ananya', name: 'Ananya Iyer', role: 'fan', text: 'Smriti Mandhana timing the ball like a dream today!' },
    { matchId: 'ipl-rcb-kkr', userId: 'usr-fan-arjun', name: 'Arjun Mehta', role: 'fan', text: 'Chinnaswamy night game — expect plenty of sixes!' },
  ];
  const insertChat = db.prepare(
    'INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const mId of ['demo', 'ipl-mi-csk', 'ind-w-aus-w', 'ipl-rcb-kkr']) {
    const cnt = db.prepare('SELECT COUNT(*) AS c FROM chat_messages WHERE match_id = ?').get(mId).c;
    if (cnt === 0) {
      chatSeeds
        .filter((s) => s.matchId === mId)
        .forEach((s, i) => {
          insertChat.run(
            crypto.randomUUID(),
            s.matchId,
            s.userId,
            s.name,
            s.role,
            s.text,
            new Date(Date.now() - (60000 - i * 15000)).toISOString()
          );
        });
    }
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
