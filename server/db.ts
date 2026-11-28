import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'rippleai.db');

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      team TEXT NOT NULL,
      role TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      access_level TEXT NOT NULL CHECK (access_level IN ('admin', 'manager', 'member'))
    );

    CREATE TABLE IF NOT EXISTS work_items (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      program TEXT NOT NULL,
      assigned_employee_id TEXT NOT NULL,
      team TEXT NOT NULL,
      status TEXT NOT NULL,
      priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
      due_date TEXT NOT NULL,
      original_due_date TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      FOREIGN KEY (assigned_employee_id) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS dependencies (
      id TEXT PRIMARY KEY,
      source_work_item_id TEXT NOT NULL,
      target_work_item_id TEXT NOT NULL,
      dependency_type TEXT NOT NULL CHECK (dependency_type IN ('blocks', 'triggers', 'requires', 'informs')),
      direction TEXT NOT NULL CHECK (direction IN ('downstream', 'bidirectional')),
      FOREIGN KEY (source_work_item_id) REFERENCES work_items(id),
      FOREIGN KEY (target_work_item_id) REFERENCES work_items(id)
    );

    CREATE TABLE IF NOT EXISTS decisions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      confidential_notes TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draft', 'Approved', 'Reversed')),
      priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
      effective_date TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      confidentiality_level TEXT NOT NULL CHECK (confidentiality_level IN ('Public', 'Internal', 'Confidential', 'Restricted')),
      version INTEGER NOT NULL DEFAULT 1,
      schedule_shift_days INTEGER NOT NULL DEFAULT 0,
      target_work_item_ids TEXT NOT NULL DEFAULT '[]',
      ai_summary TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS decision_versions (
      id TEXT PRIMARY KEY,
      decision_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      change_type TEXT NOT NULL CHECK (change_type IN ('Created', 'Approved', 'Modified', 'Reversed')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      schedule_shift_days INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      change_summary TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      impact_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (decision_id) REFERENCES decisions(id)
    );

    CREATE TABLE IF NOT EXISTS impact_records (
      id TEXT PRIMARY KEY,
      decision_id TEXT NOT NULL,
      decision_version INTEGER NOT NULL,
      work_item_id TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      team TEXT NOT NULL,
      impact_type TEXT NOT NULL CHECK (impact_type IN ('Direct', 'Indirect')),
      hop_distance INTEGER NOT NULL,
      impact_path TEXT NOT NULL,
      dependency_chain_labels TEXT NOT NULL,
      reason TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('Critical', 'High', 'Medium', 'Low')),
      old_due_date TEXT NOT NULL,
      new_due_date TEXT NOT NULL,
      old_priority TEXT NOT NULL,
      new_priority TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Active', 'Superseded', 'Resolved')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (decision_id) REFERENCES decisions(id),
      FOREIGN KEY (work_item_id) REFERENCES work_items(id),
      FOREIGN KEY (employee_id) REFERENCES employees(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      decision_id TEXT NOT NULL,
      decision_version INTEGER NOT NULL,
      impact_record_id TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      team TEXT NOT NULL,
      work_item_id TEXT NOT NULL,
      impact_type TEXT NOT NULL CHECK (impact_type IN ('Direct', 'Indirect')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      required_action TEXT NOT NULL,
      redacted_context TEXT NOT NULL,
      full_context TEXT NOT NULL,
      deadline TEXT NOT NULL,
      priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
      ack_status TEXT NOT NULL CHECK (ack_status IN ('Unread', 'Acknowledged')),
      action_status TEXT NOT NULL CHECK (action_status IN ('Pending', 'In Progress', 'Completed', 'Overdue')),
      is_superseded INTEGER NOT NULL DEFAULT 0,
      superseded_reason TEXT,
      is_corrective INTEGER NOT NULL DEFAULT 0,
      acknowledged_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (decision_id) REFERENCES decisions(id),
      FOREIGN KEY (impact_record_id) REFERENCES impact_records(id),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      FOREIGN KEY (work_item_id) REFERENCES work_items(id)
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      decision_id TEXT,
      actor_name TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hero_overrides (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_accounts (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      team TEXT NOT NULL,
      role TEXT NOT NULL,
      access_level TEXT NOT NULL CHECK (access_level IN ('admin', 'manager', 'member')),
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES user_accounts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_impacts_decision ON impact_records(decision_id, decision_version);
    CREATE INDEX IF NOT EXISTS idx_notifications_decision ON notifications(decision_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_employee ON notifications(employee_id);
    CREATE INDEX IF NOT EXISTS idx_versions_decision ON decision_versions(decision_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_account ON user_sessions(account_id);
  `);
}
