// 麦克风采集 + 音频播放工具（渲染进程）

// AudioWorklet 处理器：Float32 → Int16 PCM，累积 100ms（3200 字节）后 postMessage
const PCM_PROCESSOR = `
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Int16Array(1600)
    this.off = 0
  }
  process(inputs) {
    const ch = inputs[0][0]
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        let s = Math.max(-1, Math.min(1, ch[i]))
        this.buf[this.off++] = s < 0 ? s * 0x8000 : s * 0x7fff
        if (this.off === this.buf.length) {
          this.port.postMessage(this.buf.buffer.slice(0), [this.buf.buffer])
          this.buf = new Int16Array(1600)
          this.off = 0
        }
      }
    }
    return true
  }
}
registerProcessor('pcm-processor', PCMProcessor)
`

// 开始录音，采集 16kHz Int16 单声道 PCM，经回调送出；返回停止函数
export async function startRecording(onPcm: (pcm: ArrayBuffer) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    }
  })
  const ctx = new AudioContext({ sampleRate: 16000 })
  const blobUrl = URL.createObjectURL(new Blob([PCM_PROCESSOR], { type: 'application/javascript' }))
  await ctx.audioWorklet.addModule(blobUrl)
  URL.revokeObjectURL(blobUrl)

  const src = ctx.createMediaStreamSource(stream)
  const worklet = new AudioWorkletNode(ctx, 'pcm-processor')
  worklet.port.onmessage = (e) => onPcm(e.data as ArrayBuffer)
  src.connect(worklet)

  return () => {
    try {
      worklet.disconnect()
      src.disconnect()
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
    } catch {
      // 忽略关闭时的异常
    }
  }
}

// 播放 base64 编码的音频，返回 Promise，播放结束后 resolve
export function playAudioBase64(base64: string): Promise<void> {
  return new Promise((resolve) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const blob = new Blob([bytes], { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.onended = () => {
      URL.revokeObjectURL(url)
      resolve()
    }
    audio.onerror = (e) => {
      console.error('音频播放失败:', e)
      URL.revokeObjectURL(url)
      resolve()
    }
    audio.play().catch((e) => {
      console.error('音频 play() 被拒绝:', e)
      URL.revokeObjectURL(url)
      resolve()
    })
  })
}
