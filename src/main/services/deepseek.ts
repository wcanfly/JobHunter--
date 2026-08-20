import { getConfig } from './config'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface ChatOptions {
  temperature?: number
  json?: boolean
}

// 调用 DeepSeek（OpenAI 兼容接口），返回回复文本
export async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const config = getConfig()
  if (!config.deepseekApiKey) {
    throw new Error('未配置 DeepSeek API Key，请先在「设置」中填写')
  }

  const url = `${config.deepseekBaseUrl.replace(/\/$/, '')}/chat/completions`
  const body: Record<string, unknown> = {
    model: config.deepseekModel,
    messages,
    temperature: opts.temperature ?? config.temperature,
    stream: false
  }
  if (opts.json) {
    body.response_format = { type: 'json_object' }
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.deepseekApiKey}`
    },
    body: JSON.stringify(body)
  })

  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`DeepSeek API 错误 (${resp.status}): ${text}`)
  }

  const data = await resp.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string') {
    throw new Error('DeepSeek 返回内容为空')
  }
  return content
}

// 流式调用 DeepSeek，逐块回调增量文本，返回完整文本
export async function streamChat(
  messages: ChatMessage[],
  onDelta: (text: string) => void
): Promise<string> {
  const config = getConfig()
  if (!config.deepseekApiKey) {
    throw new Error('未配置 DeepSeek API Key，请先在「设置」中填写')
  }

  const url = `${config.deepseekBaseUrl.replace(/\/$/, '')}/chat/completions`
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.deepseekApiKey}`
    },
    body: JSON.stringify({
      model: config.deepseekModel,
      messages,
      temperature: config.temperature,
      stream: true
    })
  })

  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`DeepSeek API 错误 (${resp.status}): ${text}`)
  }

  const reader = resp.body?.getReader()
  if (!reader) throw new Error('无法读取流式响应')

  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const data = trimmed.slice(5).trim()
      if (data === '[DONE]') continue
      try {
        const json = JSON.parse(data)
        const delta = json?.choices?.[0]?.delta?.content
        if (typeof delta === 'string' && delta) {
          full += delta
          onDelta(delta)
        }
      } catch {
        // 忽略无法解析的行
      }
    }
  }
  return full
}
