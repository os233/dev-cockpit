import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { seedDatabase } from "./seed";

type GlobalWithDb = typeof globalThis & {
  __devCockpitDb?: Database.Database;
};

const globalWithDb = globalThis as GlobalWithDb;

export function resolveDbPath(): string {
  const fromEnv = process.env.OPS_DB_PATH;
  if (fromEnv && fromEnv.trim()) {
    return path.resolve(fromEnv.trim());
  }
  return path.join(process.cwd(), "data", "dev-cockpit.db");
}

function createSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS services (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      name            TEXT    NOT NULL,
      url             TEXT    NOT NULL,
      method          TEXT    NOT NULL DEFAULT 'GET'   CHECK (method IN ('GET', 'HEAD')),
      status          TEXT    NOT NULL DEFAULT 'unknown' CHECK (status IN ('up', 'down', 'unknown')),
      latency_ms      INTEGER,
      last_checked_at TEXT,
      created_at      TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_services_status ON services(status);

    CREATE TABLE IF NOT EXISTS job_logs (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      job_name       TEXT    NOT NULL,
      status         TEXT    NOT NULL CHECK (status IN ('success', 'failed', 'running')),
      duration_ms    INTEGER,
      output_summary TEXT    NOT NULL DEFAULT '',
      created_at     TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_job_logs_created_at ON job_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_job_logs_status     ON job_logs(status);

    CREATE TABLE IF NOT EXISTS api_accounts (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      provider          TEXT    NOT NULL,
      name              TEXT    NOT NULL,
      remaining_balance REAL    NOT NULL CHECK (remaining_balance >= 0),
      monthly_budget    REAL    NOT NULL CHECK (monthly_budget > 0),
      currency          TEXT    NOT NULL CHECK (currency IN ('USD', 'CNY')),
      alert_threshold   REAL    NOT NULL CHECK (alert_threshold >= 0),
      updated_at        TEXT    NOT NULL
    );
  `);
}

/**
 * 单例连接。首次打开（数据库文件不存在或为空）时自动建表并写入演示数据。
 */
export function getDb(): Database.Database {
  if (globalWithDb.__devCockpitDb) {
    return globalWithDb.__devCockpitDb;
  }

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const isNewDatabase =
    !fs.existsSync(/* turbopackIgnore: true */ dbPath) ||
    fs.statSync(/* turbopackIgnore: true */ dbPath).size === 0;

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  createSchema(db);
  if (isNewDatabase) {
    seedDatabase(db);
    console.log(`[db] 初始化数据库并写入演示数据: ${dbPath}`);
  }

  globalWithDb.__devCockpitDb = db;
  return db;
}
