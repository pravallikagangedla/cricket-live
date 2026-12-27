import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("data");
fs.mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(path.join(dir, "krikbuzz.sqlite"));
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'LIVE',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS balls (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id TEXT NOT NULL,
  cycle INTEGER NOT NULL DEFAULT 1,
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  ball_no INTEGER NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs INTEGER NOT NULL,
  extras INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  wicket INTEGER NOT NULL DEFAULT 0,
  legal INTEGER NOT NULL DEFAULT 1,
  commentary TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(match_id) REFERENCES matches(id)
);
CREATE INDEX IF NOT EXISTS balls_match_seq ON balls(match_id, seq);
CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

// Safe additive migration for databases created by the earlier starter version.
const ballColumns = new Set(db.prepare("PRAGMA table_info(balls)").all().map((column) => column.name));
if (!ballColumns.has("cycle")) db.exec("ALTER TABLE balls ADD COLUMN cycle INTEGER NOT NULL DEFAULT 1");

const predictionColumns = db.prepare("PRAGMA table_info(predictions)").all();
if (predictionColumns.length && !predictionColumns.some((column) => column.name === "cycle")) {
  db.exec(`
    ALTER TABLE predictions RENAME TO predictions_legacy;
    CREATE TABLE predictions (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL DEFAULT 1,
      innings INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      bucket TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      scored INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, match_id, cycle, innings, over_no)
    );
    INSERT INTO predictions(id,user_id,match_id,cycle,innings,over_no,bucket,points,scored)
      SELECT id,user_id,match_id,1,innings,over_no,bucket,points,scored FROM predictions_legacy;
    DROP TABLE predictions_legacy;
  `);
} else if (!predictionColumns.length) {
  db.exec(`CREATE TABLE predictions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    match_id TEXT NOT NULL,
    cycle INTEGER NOT NULL DEFAULT 1,
    innings INTEGER NOT NULL,
    over_no INTEGER NOT NULL,
    bucket TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    scored INTEGER NOT NULL DEFAULT 0,
    UNIQUE(user_id, match_id, cycle, innings, over_no)
  )`);
}

db.exec("CREATE INDEX IF NOT EXISTS balls_match_cycle ON balls(match_id, cycle, innings, over_no)");
db.exec("CREATE INDEX IF NOT EXISTS predictions_match_cycle ON predictions(match_id, cycle, innings, over_no)");

export function seedMatch() {
  db.prepare("INSERT OR IGNORE INTO matches(id,title,team_a,team_b,status) VALUES('demo','India vs Australia · T20','India','Australia','LIVE')").run();
}
