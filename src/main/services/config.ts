import { app } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync } from 'fs'

interface AppConfig {
  deepseekApiKey: string
  deepseekBaseUrl: string
  deepseekModel: string
  dashscopeApiKey: string
  searchApiKey: string
  temperature: number
}

const DEFAULT_CONFIG: AppConfig = {
  deepseekApiKey: '',
  deepseekBaseUrl: 'https://api.deepseek.com',
  deepseekModel: 'deepseek-chat',
  dashscopeApiKey: '',
  searchApiKey: '',
  temperature: 0.7
}

let cache: AppConfig | null = null

function configPath(): string {
  return join(app.getPath('userData'), 'config.json')
}

export function getConfig(): AppConfig {
  if (cache) return cache
  const p = configPath()
  let loaded: AppConfig = { ...DEFAULT_CONFIG }
  if (existsSync(p)) {
    try {
      loaded = { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(p, 'utf-8')) }
    } catch {
      // 解析失败则沿用默认配置
    }
  }
  cache = loaded
  return loaded
}

export function setConfig(patch: Partial<AppConfig>): AppConfig {
  const next = { ...getConfig(), ...patch }
  cache = next
  writeFileSync(configPath(), JSON.stringify(next, null, 2))
  return next
}
