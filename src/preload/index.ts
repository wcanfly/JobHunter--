import { contextBridge, ipcRenderer } from 'electron'

// 暴露给渲染进程的白名单 API（contextBridge 隔离，renderer 无法直接碰 node/ipc）
const api = {
  db: {
    list: (table: string) => ipcRenderer.invoke('db:list', table),
    get: (table: string, id: number) => ipcRenderer.invoke('db:get', table, id),
    insert: (table: string, data: Record<string, unknown>) => ipcRenderer.invoke('db:insert', table, data),
    update: (table: string, id: number, data: Record<string, unknown>) =>
      ipcRenderer.invoke('db:update', table, id, data),
    remove: (table: string, id: number) => ipcRenderer.invoke('db:remove', table, id),
    find: (table: string, where: Record<string, unknown>) => ipcRenderer.invoke('db:find', table, where)
  },
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    set: (patch: Record<string, unknown>) => ipcRenderer.invoke('config:set', patch)
  },
  ai: {
    match: (jdText: string, resumeText: string) => ipcRenderer.invoke('ai:match', jdText, resumeText),
    analyzeInterview: (content: string, resumeText: string) =>
      ipcRenderer.invoke('ai:analyzeInterview', content, resumeText),
    analyzeRecord: (input: {
      company: string
      round: string
      questions: string
      feedback: string
      improvement: string
      score: number
    }) => ipcRenderer.invoke('ai:analyzeRecord', input),
    chat: (messages: { role: string; content: string }[]) => ipcRenderer.invoke('ai:chat', messages),
    optimizeResume: (resumeText: string, jdText: string) =>
      ipcRenderer.invoke('ai:optimizeResume', resumeText, jdText),
    generatePlan: (gapText: string) => ipcRenderer.invoke('ai:generatePlan', gapText),
    rateOffer: (input: { company: string; title: string; salary: string; jd: string }) =>
      ipcRenderer.invoke('offer:rate', input),
    rateResume: (resumeText: string) => ipcRenderer.invoke('ai:rateResume', resumeText),
    summarizeConversation: (existingSummary: string, messages: { role: string; content: string }[]) =>
      ipcRenderer.invoke('ai:summarizeConversation', existingSummary, messages),
    generateTitle: (firstMessage: string) => ipcRenderer.invoke('ai:generateTitle', firstMessage),
    chatStream: (
      messages: { role: string; content: string }[],
      onDelta: (delta: string) => void,
      onDone: (full: string) => void,
      onError: (message: string) => void
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const deltaHandler = (_e: unknown, p: { id: string; delta: string }): void => {
        if (p.id === id) onDelta(p.delta)
      }
      const doneHandler = (_e: unknown, p: { id: string; full: string }): void => {
        if (p.id === id) {
          cleanup()
          onDone(p.full)
        }
      }
      const errorHandler = (_e: unknown, p: { id: string; message: string }): void => {
        if (p.id === id) {
          cleanup()
          onError(p.message)
        }
      }
      const cleanup = (): void => {
        ipcRenderer.removeListener('ai:chatStreamDelta', deltaHandler)
        ipcRenderer.removeListener('ai:chatStreamDone', doneHandler)
        ipcRenderer.removeListener('ai:chatStreamError', errorHandler)
      }
      ipcRenderer.on('ai:chatStreamDelta', deltaHandler)
      ipcRenderer.on('ai:chatStreamDone', doneHandler)
      ipcRenderer.on('ai:chatStreamError', errorHandler)
      ipcRenderer.send('ai:chatStream', { id, messages })
    }
  },
  file: {
    import: () => ipcRenderer.invoke('file:import'),
    saveMarkdown: (input: { defaultName: string; content: string }) =>
      ipcRenderer.invoke('file:saveMarkdown', input)
  },
  interview: {
    types: () => ipcRenderer.invoke('interview:types'),
    tones: () => ipcRenderer.invoke('interview:tones'),
    directions: () => ipcRenderer.invoke('interview:directions'),
    systemPrompt: (input: {
      type: { name: string; persona: string }
      tone: { name: string; persona: string }
      direction: string
      jd: string
      resume: string
      outlineText: string
    }) => ipcRenderer.invoke('ai:interviewSystemPrompt', input),
    outline: (input: { direction: string; jd: string; resume: string; styleHint: string }) =>
      ipcRenderer.invoke('ai:interviewOutline', input),
    judgeProbe: (question: string, answer: string) =>
      ipcRenderer.invoke('ai:judgeProbe', question, answer),
    report: (input: { direction: string; jd: string; resume: string; transcript: string }) =>
      ipcRenderer.invoke('ai:interviewReport', input)
  },
  speech: {
    asrStart: () => ipcRenderer.invoke('speech:asrStart'),
    asrSendAudio: (id: string, pcm: ArrayBuffer) =>
      ipcRenderer.send('speech:asrSendAudio', { id, pcm }),
    asrStop: (id: string) => ipcRenderer.send('speech:asrStop', id),
    asrOnResult: (cb: (p: { id: string; text: string; isFinal: boolean }) => void) => {
      const handler = (_e: unknown, p: { id: string; text: string; isFinal: boolean }): void =>
        cb(p)
      ipcRenderer.on('speech:asrResult', handler)
      return () => ipcRenderer.removeListener('speech:asrResult', handler)
    },
    asrOnError: (cb: (p: { id: string; message: string }) => void) => {
      const handler = (_e: unknown, p: { id: string; message: string }): void => cb(p)
      ipcRenderer.on('speech:asrError', handler)
      return () => ipcRenderer.removeListener('speech:asrError', handler)
    },
    tts: (text: string, voice?: string) => ipcRenderer.invoke('speech:tts', text, voice)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
