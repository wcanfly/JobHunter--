import initSqlJs, { Database, SqlJsStatic } from 'sql.js'
import { app } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { SCHEMA } from './schema'

let db: Database | null = null
let dbPath = ''

// 把内存数据库导出为二进制，写回磁盘（sql.js 是内存库，需手动持久化）
function persist(): void {
  if (!db) return
  writeFileSync(dbPath, Buffer.from(db.export()))
}

export async function initDatabase(): Promise<void> {
  // 不传 locateFile：sql.js 在 Node 环境自动用 __dirname 定位 node_modules 里的 wasm
  const SQL: SqlJsStatic = await initSqlJs()
  dbPath = join(app.getPath('userData'), 'job-hunter.db')

  if (existsSync(dbPath)) {
    db = new SQL.Database(readFileSync(dbPath))
  } else {
    db = new SQL.Database()
  }
  // 幂等建表：文件存在时也执行，确保新增的表被创建并持久化
  db.run(SCHEMA)
  // 迁移：给已存在的 resumes 表补加评分字段（新表已含，此处幂等，重复则忽略）
  try {
    db.run('ALTER TABLE resumes ADD COLUMN score INTEGER DEFAULT 0')
  } catch {
    /* 字段已存在 */
  }
  try {
    db.run("ALTER TABLE resumes ADD COLUMN rating_detail TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  // 迁移：给 match_reports 补加字段（新表已含，此处幂等）
  const matchCols = [
    ["title", "TEXT DEFAULT ''"],
    ["company", "TEXT DEFAULT ''"],
    ["jd_content", "TEXT DEFAULT ''"],
    ["resume_name", "TEXT DEFAULT ''"],
    ["result_detail", "TEXT DEFAULT ''"]
  ]
  for (const [col, def] of matchCols) {
    try {
      db.run(`ALTER TABLE match_reports ADD COLUMN ${col} ${def}`)
    } catch {
      /* 字段已存在 */
    }
  }
  // 迁移：面经/面试记录补加 AI 分析字段（幂等）
  try {
    db.run("ALTER TABLE interviews ADD COLUMN analysis TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  try {
    db.run("ALTER TABLE interview_records ADD COLUMN analysis TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  // 迁移：投递记录补加 base 地 / 重点标记字段（幂等）
  try {
    db.run("ALTER TABLE applications ADD COLUMN base TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  try {
    db.run('ALTER TABLE applications ADD COLUMN important INTEGER DEFAULT 0')
  } catch {
    /* 字段已存在 */
  }
  // 数据迁移：已挂 → 终止流程（精确等值匹配，天然幂等；出错应抛出而非吞掉）
  db.run("UPDATE applications SET status = '终止流程' WHERE status = '已挂'")
  // 迁移：chat_sessions 补加摘要压缩字段（幂等）
  try {
    db.run("ALTER TABLE chat_sessions ADD COLUMN summary TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  try {
    db.run('ALTER TABLE chat_sessions ADD COLUMN summary_upto INTEGER DEFAULT 0')
  } catch {
    /* 字段已存在 */
  }
  // 迁移：截止提醒补加 公司/环节 字段（幂等；早期版本 reminders 仅有 title 列）
  try {
    db.run("ALTER TABLE reminders ADD COLUMN company TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  try {
    db.run("ALTER TABLE reminders ADD COLUMN stage TEXT DEFAULT ''")
  } catch {
    /* 字段已存在 */
  }
  persist()
}

function getDb(): Database {
  if (!db) throw new Error('数据库未初始化')
  return db
}

// 写操作：执行后立即持久化（个人工具数据量小，无需 debounce）
export function run(sql: string, params: unknown[] = []): void {
  getDb().run(sql, params as never)
  persist()
}

export function queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
  const stmt = getDb().prepare(sql)
  stmt.bind(params as never)
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

export function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T | undefined {
  return queryAll<T>(sql, params)[0]
}

export function lastInsertId(): number {
  const rows = queryAll<{ id: number }>('SELECT last_insert_rowid() AS id')
  return rows[0]?.id ?? 0
}
