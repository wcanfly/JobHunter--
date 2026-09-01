import WebSocket from 'ws'
import { randomUUID } from 'crypto'
import { getConfig } from './config'

const ASR_URL = 'wss://dashscope.aliyuncs.com/api-ws/v1/inference'
const TTS_URL = 'https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer'

// 面试官可选音色（cosyvoice-v2 官方确认有效的音色）
export const TTS_VOICES = [
  'longxiaochun_v2', // 知性女声
  'longwan_v2', // 活力男声
  'longyumi_v2' // 知性女声
]

// 实时语音识别会话（Paraformer-realtime-v2）
export class AsrSession {
  private socket: WebSocket | null = null
  private taskId = randomUUID()
  private started = false
  onResult: (text: string, isFinal: boolean) => void = () => {}
  onError: (msg: string) => void = () => {}

  get id(): string {
    return this.taskId
  }

  async start(): Promise<void> {
    const config = getConfig()
    if (!config.dashscopeApiKey) throw new Error('未配置 DashScope API Key（语音识别需要）')

    const socket = new WebSocket(ASR_URL, {
      headers: { Authorization: `Bearer ${config.dashscopeApiKey}` }
    })
    this.socket = socket
    socket.binaryType = 'arraybuffer'

    socket.on('message', (data) => this.handleMessage(data))
    socket.on('error', (e) => this.onError(e.message))
    socket.on('close', () => {
      this.started = false
    })

    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => {
        socket.send(JSON.stringify(this.runTaskMessage()))
        resolve()
      })
      socket.once('error', (e) => reject(e))
    })
  }

  private runTaskMessage(): Record<string, unknown> {
    return {
      header: { action: 'run-task', task_id: this.taskId, streaming: 'duplex' },
      payload: {
        task_group: 'audio',
        task: 'asr',
        function: 'recognition',
        model: 'paraformer-realtime-v2',
        input: {},
        parameters: {
          format: 'pcm',
          sample_rate: 16000,
          disfluency_removal_enabled: false,
          language_hints: ['zh']
        }
      }
    }
  }

  private handleMessage(data: WebSocket.RawData): void {
    try {
      const msg = JSON.parse(data.toString())
      const event = msg.header?.event
      if (event === 'task-started') {
        this.started = true
      } else if (event === 'result-generated') {
        const sentence = msg.payload?.output?.sentence
        if (sentence && !sentence.heartbeat && sentence.text) {
          this.onResult(sentence.text, sentence.sentence_end === true)
        }
      } else if (event === 'task-failed') {
        this.onError(msg.payload?.output?.message || '语音识别失败')
      }
    } catch {
      // 忽略无法解析的非 JSON 消息
    }
  }

  // 发送一帧 PCM（Int16 16kHz 单声道）
  sendAudio(pcm: Buffer): void {
    if (this.socket && this.started) {
      this.socket.send(pcm)
    }
  }

  // 结束识别，发 finish-task 后关闭连接
  stop(): void {
    if (this.socket && this.started) {
      try {
        this.socket.send(
          JSON.stringify({
            header: { action: 'finish-task', task_id: this.taskId, streaming: 'duplex' },
            payload: { input: {} }
          })
        )
      } catch {
        // 连接可能已关闭
      }
    }
    setTimeout(() => {
      this.socket?.close()
      this.socket = null
      this.started = false
    }, 800)
  }
}

// 语音合成（CosyVoice），返回音频 base64
export async function synthesizeTts(text: string, voice?: string): Promise<string> {
  const config = getConfig()
  if (!config.dashscopeApiKey) throw new Error('未配置 DashScope API Key（语音合成需要）')

  const chosenVoice = voice || TTS_VOICES[Math.floor(Math.random() * TTS_VOICES.length)]
  const resp = await fetch(TTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.dashscopeApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'cosyvoice-v2',
      input: {
        text,
        voice: chosenVoice,
        format: 'mp3',
        sample_rate: 24000
      }
    })
  })

  if (!resp.ok) {
    const body = await resp.text()
    throw new Error(`TTS 请求失败 (${resp.status}): ${body.slice(0, 200)}`)
  }

  const data = (await resp.json()) as { output?: { audio?: { url?: string } } }
  const audioUrl = data?.output?.audio?.url
  if (!audioUrl) throw new Error('TTS 返回音频为空')

  // 下载音频，转 base64 返回给渲染进程播放
  const audioResp = await fetch(audioUrl)
  if (!audioResp.ok) throw new Error('TTS 音频下载失败')
  const audioBuf = await audioResp.arrayBuffer()
  return Buffer.from(audioBuf).toString('base64')
}
