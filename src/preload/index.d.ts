export interface DbApi {
  list: (table: string) => Promise<any[]>
  get: (table: string, id: number) => Promise<any>
  insert: (table: string, data: Record<string, unknown>) => Promise<number>
  update: (table: string, id: number, data: Record<string, unknown>) => Promise<void>
  remove: (table: string, id: number) => Promise<void>
  find: (table: string, where: Record<string, unknown>) => Promise<any[]>
}

export interface AppConfig {
  deepseekApiKey: string
  deepseekBaseUrl: string
  deepseekModel: string
  searchApiKey: string
  temperature: number
}

export interface ConfigApi {
  get: () => Promise<AppConfig>
  set: (patch: Record<string, unknown>) => Promise<AppConfig>
}

export interface MatchResult {
  title: string
  score: number
  summary: string
  matched_skills: string[]
  missing_skills: string[]
  suggestions: string[]
  radar: { [key: string]: number }
}

export interface InterviewQuestion {
  category: string
  question: string
  reference_answer: string
}

export interface InterviewAnalysis {
  summary: string
  questions: InterviewQuestion[]
  resume_suggestions: string[]
}

export interface InterviewRecordAnalysis {
  summary: string
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
}

export interface OptimizeResult {
  optimized_content: string
  changes: string[]
}

export interface PlanItem {
  topic: string
  detail: string
  resources: string
}

export interface LearningPlan {
  title: string
  items: PlanItem[]
}

export interface SearchResult {
  title: string
  url: string
  content: string
  score?: number
}

export interface OfferRatingResult {
  score: number
  dimensions: { [key: string]: number }
  reason: string
  pros: string[]
  cons: string[]
}

export interface OfferRateResult {
  rating: OfferRatingResult
  sources: SearchResult[]
}

export interface ResumeRatingResult {
  score: number
  dimensions: { [key: string]: number }
  summary: string
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
}

export interface FileImportResult {
  filePath: string
  name: string
  content: string
}

export interface AiApi {
  match: (jdText: string, resumeText: string) => Promise<MatchResult>
  analyzeInterview: (content: string, resumeText: string) => Promise<InterviewAnalysis>
  analyzeRecord: (input: {
    company: string
    round: string
    questions: string
    feedback: string
    improvement: string
    score: number
  }) => Promise<InterviewRecordAnalysis>
  chat: (messages: { role: string; content: string }[]) => Promise<string>
  chatStream: (
    messages: { role: string; content: string }[],
    onDelta: (delta: string) => void,
    onDone: (full: string) => void,
    onError: (message: string) => void
  ) => void
  optimizeResume: (resumeText: string, jdText: string) => Promise<OptimizeResult>
  generatePlan: (gapText: string) => Promise<LearningPlan>
  rateOffer: (input: {
    company: string
    title: string
    salary: string
    jd: string
  }) => Promise<OfferRateResult>
  rateResume: (resumeText: string) => Promise<ResumeRatingResult>
  summarizeConversation: (existingSummary: string, messages: { role: string; content: string }[]) => Promise<string>
  generateTitle: (firstMessage: string) => Promise<string>
}

export interface FileApi {
  import: () => Promise<FileImportResult | null>
  saveMarkdown: (input: { defaultName: string; content: string }) => Promise<string | null>
}

export interface InterviewApi {
  types: () => Promise<{ id: string; name: string; persona: string; unlimitedProbe: boolean }[]>
  tones: () => Promise<{ id: string; name: string; persona: string }[]>
  directions: () => Promise<string[]>
  systemPrompt: (input: {
    type: { name: string; persona: string }
    tone: { name: string; persona: string }
    direction: string
    jd: string
    resume: string
    outlineText: string
  }) => Promise<string>
  outline: (input: {
    direction: string
    jd: string
    resume: string
    styleHint: string
  }) => Promise<{ question: string; probe_points: string[] }[]>
  judgeProbe: (question: string, answer: string) => Promise<{ action: string; text: string }>
  report: (input: { direction: string; jd: string; resume: string; transcript: string }) => Promise<Record<string, unknown>>
}

export interface SpeechApi {
  asrStart: () => Promise<string>
  asrSendAudio: (id: string, pcm: ArrayBuffer) => void
  asrStop: (id: string) => void
  asrOnResult: (cb: (p: { id: string; text: string; isFinal: boolean }) => void) => () => void
  asrOnError: (cb: (p: { id: string; message: string }) => void) => () => void
  tts: (text: string, voice?: string) => Promise<string>
}

export interface Api {
  db: DbApi
  config: ConfigApi
  ai: AiApi
  file: FileApi
  interview: InterviewApi
  speech: SpeechApi
}

declare global {
  interface Window {
    api: Api
  }
}
