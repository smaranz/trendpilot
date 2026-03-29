import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'trendpilot.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initTables(db);
  }
  return db;
}

function initTables(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS signals (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      url TEXT,
      raw_score INTEGER DEFAULT 0,
      relevance_score INTEGER,
      virality_score INTEGER,
      content_brief TEXT,
      video_url TEXT,
      video_prompt TEXT,
      status TEXT DEFAULT 'pending',
      feedback TEXT,
      context_snapshot TEXT,
      cycle_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cycles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT,
      signals_found INTEGER DEFAULT 0,
      signals_pre_filtered INTEGER DEFAULT 0,
      signals_passed INTEGER DEFAULT 0,
      hit_rate REAL,
      threshold_used INTEGER,
      context_tokens_used INTEGER,
      status TEXT DEFAULT 'running'
    );

    CREATE TABLE IF NOT EXISTS agent_config (
      id INTEGER PRIMARY KEY DEFAULT 1,
      relevance_threshold INTEGER DEFAULT 40,
      source_weights TEXT DEFAULT '{"reddit": 0.8}',
      niche TEXT DEFAULT 'AI and tech tutorials',
      niche_keywords TEXT DEFAULT '["AI", "machine learning", "coding", "tech"]',
      context_rules TEXT DEFAULT '[]',
      updated_at TEXT DEFAULT (datetime('now')),
      updated_by TEXT DEFAULT 'system'
    );

    CREATE TABLE IF NOT EXISTS agent_logs (
      id TEXT PRIMARY KEY,
      agent_name TEXT NOT NULL,
      action TEXT NOT NULL,
      context_layer TEXT,
      details TEXT,
      cycle_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS context_evolution_log (
      id TEXT PRIMARY KEY,
      cycle_id INTEGER,
      change_type TEXT,
      old_value TEXT,
      new_value TEXT,
      reason TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS group_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cycle_id INTEGER,
      agent TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      model TEXT,
      signal_id TEXT,
      signal_title TEXT,
      video_url TEXT,
      timestamp TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agent_runtime_state (
      agent_id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Ensure default agent_config row exists
  const row = db.prepare('SELECT id FROM agent_config WHERE id = 1').get();
  if (!row) {
    db.prepare('INSERT INTO agent_config (id) VALUES (1)').run();
  }

  ensureColumn(db, 'signals', 'video_research', 'TEXT');
  ensureColumn(db, 'signals', 'video_generation_model', 'TEXT');
  ensureColumn(db, 'signals', 'video_narration_url', 'TEXT');
}

function ensureColumn(
  db: Database.Database,
  tableName: string,
  columnName: string,
  definition: string
) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  const exists = columns.some((column) => column.name === columnName);

  if (!exists) {
    try {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('duplicate column name')) {
        throw error;
      }
    }
  }
}

export type Signal = {
  id: string;
  title: string;
  source: string;
  url: string | null;
  raw_score: number;
  relevance_score: number | null;
  virality_score: number | null;
  content_brief: string | null;
  video_url: string | null;
  video_prompt: string | null;
  video_research: string | null;
  video_generation_model: string | null;
  video_narration_url: string | null;
  status: string;
  feedback: string | null;
  context_snapshot: string | null;
  cycle_id: number | null;
  created_at: string;
};

export type Cycle = {
  id: number;
  started_at: string;
  completed_at: string | null;
  signals_found: number;
  signals_pre_filtered: number;
  signals_passed: number;
  hit_rate: number | null;
  threshold_used: number | null;
  context_tokens_used: number | null;
  status: string;
};

export type AgentConfig = {
  id: number;
  relevance_threshold: number;
  source_weights: string;
  niche: string;
  niche_keywords: string;
  context_rules: string;
  updated_at: string;
  updated_by: string;
};

export type AgentLog = {
  id: string;
  agent_name: string;
  action: string;
  context_layer: string | null;
  details: string | null;
  cycle_id: number | null;
  created_at: string;
};

export type EvolutionEntry = {
  id: string;
  cycle_id: number | null;
  change_type: string | null;
  old_value: string | null;
  new_value: string | null;
  reason: string | null;
  created_at: string;
};
