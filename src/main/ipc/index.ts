import { ipcMain, dialog } from 'electron'
import { queryAll, queryOne, run, lastInsertId } from '../db'
import { getConfig, setConfig } from '../services/config'
import {
  matchJD,
  analyzeInterview,
  analyzeRecord,
  optimizeResume,
  generatePlan,
  rateOffer,
  rateResume,
  summarizeConversation,
  generateTitle
} from '../services/ai'
import { chat, streamChat, ChatMessage } from '../services/deepseek'
import { searchCompany } from '../services/search'
import { parseFileContent, FILE_FILTERS } from '../services/parseFile'

// 白名单表名 + 列名校验，防止 SQL 注入（虽然是本地私人应用，仍按严谨标准做）
const TABLES = new Set([
  'resumes',
  'jds',
  'applications',
  'interviews',
  'interview_questions',
  'interview_records',
  'match_reports',
  'learning_plans',
  'offer_ratings',
  'chat_sessions',
  'chat_messages'
])

function assertTable(table: string): void {
  if (!TABLES.has(table)) throw new Error(`非法表名: ${table}`)
}

function assertColumn(col: string): void {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(col)) throw new Error(`非法列名: ${col}`)
}

// 通用 CRUD：按表名 + 白名单列名，renderer 不接触原始 SQL
export function registerIpcHandlers(): void {
  ipcMain.handle('db:list', (_e, table: string) => {
    assertTable(table)
    return queryAll(`SELECT * FROM ${table} ORDER BY id DESC`)
  })

  ipcMain.handle('db:get', (_e, table: string, id: number) => {
    assertTable(table)
    return queryOne(`SELECT * FROM ${table} WHERE id = ?`, [id])
  })

  ipcMain.handle('db:insert', (_e, table: string, data: Record<string, unknown>) => {
    assertTable(table)
    const keys = Object.keys(data)
    keys.forEach(assertColumn)
    const cols = keys.join(', ')
    const placeholders = keys.map(() => '?').join(', ')
    run(`INSERT INTO ${table} (${cols}) VALUES (${placeholders})`, keys.map((k) => data[k] ?? null))
    return lastInsertId()
  })

  ipcMain.handle('db:update', (_e, table: string, id: number, data: Record<string, unknown>) => {
    assertTable(table)
    const keys = Object.keys(data)
    keys.forEach(assertColumn)
    const setClause = keys.map((k) => `${k} = ?`).join(', ')
    run(`UPDATE ${table} SET ${setClause} WHERE id = ?`, [...keys.map((k) => data[k] ?? null), id])
  })

  ipcMain.handle('db:remove', (_e, table: string, id: number) => {
    assertTable(table)
    run(`DELETE FROM ${table} WHERE id = ?`, [id])
  })

  // 条件查询（用于按外键过滤，如按 session_id 查消息）
  ipcMain.handle('db:find', (_e, table: string, where: Record<string, unknown>) => {
    assertTable(table)
    const keys = Object.keys(where)
    keys.forEach(assertColumn)
    if (keys.length === 0) return queryAll(`SELECT * FROM ${table} ORDER BY id ASC`)
    const whereClause = keys.map((k) => `${k} = ?`).join(' AND ')
    return queryAll(`SELECT * FROM ${table} WHERE ${whereClause} ORDER BY id ASC`, keys.map((k) => where[k]))
  })

  // 配置（DeepSeek key 等）
  ipcMain.handle('config:get', () => getConfig())
  ipcMain.handle('config:set', (_e, patch: Record<string, unknown>) => setConfig(patch))

  // AI 能力（耗时网络调用，异步 handler）
  ipcMain.handle('ai:match', (_e, jdText: string, resumeText: string) => matchJD(jdText, resumeText))
  ipcMain.handle('ai:analyzeInterview', (_e, content: string, resumeText: string) =>
    analyzeInterview(content, resumeText)
  )
  ipcMain.handle(
    'ai:analyzeRecord',
    (
      _e,
      input: { company: string; round: string; questions: string; feedback: string; improvement: string; score: number }
    ) => analyzeRecord(input)
  )
  ipcMain.handle('ai:chat', (_e, messages: ChatMessage[]) => chat(messages, { temperature: 0.7 }))
  ipcMain.handle('ai:optimizeResume', (_e, resumeText: string, jdText: string) =>
    optimizeResume(resumeText, jdText)
  )
  ipcMain.handle('ai:generatePlan', (_e, gapText: string) => generatePlan(gapText))

  // 流式对话：用 on/send 逐块推送（ipcMain.handle 无法流式）
  ipcMain.on('ai:chatStream', (event, opts: { id: string; messages: ChatMessage[] }) => {
    streamChat(opts.messages, (delta) => {
      event.sender.send('ai:chatStreamDelta', { id: opts.id, delta })
    })
      .then((full) => {
        event.sender.send('ai:chatStreamDone', { id: opts.id, full })
      })
      .catch((e) => {
        event.sender.send('ai:chatStreamError', { id: opts.id, message: (e as Error).message })
      })
  })

  // Offer 评分：搜索网络评价 + AI 综合打分
  ipcMain.handle(
    'offer:rate',
    async (_e, input: { company: string; title: string; salary: string; jd: string }) => {
      const results = await searchCompany(`${input.company} ${input.title} 公司评价 加班强度 福利`)
      const rating = await rateOffer({ ...input, searchResults: results })
      return { rating, sources: results }
    }
  )

  // 文件导入：打开系统对话框选文件并解析为文本
  ipcMain.handle('file:import', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: FILE_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const filePath = result.filePaths[0]
    const name = filePath.split(/[\\/]/).pop() ?? filePath
    const content = await parseFileContent(filePath)
    return { filePath, name, content }
  })

  // 简历打分
  ipcMain.handle('ai:rateResume', (_e, resumeText: string) => rateResume(resumeText))

  // 对话摘要压缩
  ipcMain.handle(
    'ai:summarizeConversation',
    (_e, existingSummary: string, messages: { role: string; content: string }[]) =>
      summarizeConversation(existingSummary, messages)
  )

  // 对话标题生成
  ipcMain.handle('ai:generateTitle', (_e, firstMessage: string) => generateTitle(firstMessage))
}
