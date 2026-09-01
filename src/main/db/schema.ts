// 10 张核心表的建表语句（sql.js / SQLite 语法）
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  direction TEXT DEFAULT '',
  content TEXT DEFAULT '',
  raw_content TEXT DEFAULT '',
  score INTEGER DEFAULT 0,
  rating_detail TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS jds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT DEFAULT '',
  title TEXT DEFAULT '',
  description TEXT NOT NULL,
  source TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  title TEXT DEFAULT '',
  status TEXT DEFAULT '待投递',
  salary TEXT DEFAULT '',
  source TEXT DEFAULT '',
  jd_id INTEGER,
  resume_id INTEGER,
  notes TEXT DEFAULT '',
  applied_at TEXT DEFAULT '',
  base TEXT DEFAULT '',
  important INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS interviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT DEFAULT '',
  title TEXT DEFAULT '',
  content TEXT NOT NULL,
  source TEXT DEFAULT '',
  analysis TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS interview_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id INTEGER,
  application_id INTEGER,
  question TEXT NOT NULL,
  category TEXT DEFAULT '',
  reference_answer TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS interview_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER,
  company TEXT DEFAULT '',
  round TEXT DEFAULT '',
  date TEXT DEFAULT '',
  questions TEXT DEFAULT '',
  feedback TEXT DEFAULT '',
  improvement TEXT DEFAULT '',
  score INTEGER DEFAULT 0,
  analysis TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS match_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT DEFAULT '',
  company TEXT DEFAULT '',
  jd_content TEXT DEFAULT '',
  resume_name TEXT DEFAULT '',
  score INTEGER DEFAULT 0,
  result_detail TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS learning_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  items TEXT DEFAULT '',
  status TEXT DEFAULT '进行中',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT DEFAULT '',
  role TEXT DEFAULT 'general',
  context_type TEXT DEFAULT '',
  context_id INTEGER,
  summary TEXT DEFAULT '',
  summary_upto INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS offer_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  title TEXT DEFAULT '',
  salary TEXT DEFAULT '',
  jd TEXT DEFAULT '',
  score INTEGER DEFAULT 0,
  dimensions TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  pros TEXT DEFAULT '',
  cons TEXT DEFAULT '',
  sources TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT DEFAULT '',
  stage TEXT DEFAULT '',
  deadline TEXT DEFAULT '',
  done INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS mock_interviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT DEFAULT '',
  direction TEXT DEFAULT '',
  style TEXT DEFAULT '',
  resume_text TEXT DEFAULT '',
  jd_text TEXT DEFAULT '',
  transcript TEXT DEFAULT '',
  report_markdown TEXT DEFAULT '',
  score INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
`
