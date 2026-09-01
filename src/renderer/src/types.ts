// 数据实体类型（与主进程 SQLite 表字段一一对应）

export interface Resume {
  id: number
  name: string
  direction: string
  content: string
  raw_content: string
  score: number
  rating_detail: string
  created_at: string
  updated_at: string
}

export interface Application {
  id: number
  company: string
  title: string
  status: string
  salary: string
  source: string
  jd_id: number | null
  resume_id: number | null
  notes: string
  applied_at: string
  base: string
  important: number
  created_at: string
  updated_at: string
}

export interface Interview {
  id: number
  company: string
  title: string
  content: string
  source: string
  analysis: string
  created_at: string
}

export interface Reminder {
  id: number
  company: string
  stage: string
  deadline: string
  done: number
  created_at: string
}

export interface InterviewRecord {
  id: number
  application_id: number | null
  company: string
  round: string
  date: string
  questions: string
  feedback: string
  improvement: string
  score: number
  analysis: string
  created_at: string
}

// 投递状态流转顺序
export const APPLICATION_STATUS = ['待投递', '已投递', '测评', 'AI面', '笔试', '一面', '二面', '三面', 'HR面', 'Offer', '终止流程']

// 求职方向
export const DIRECTIONS = ['后端', '前端', '算法', 'AI应用', 'AI全栈', '产品', '其他']

// AI 返回类型（与主进程 services/ai.ts 保持一致）
export interface MatchResult {
  title: string
  score: number
  summary: string
  matched_skills: string[]
  missing_skills: string[]
  suggestions: string[]
  radar: { [key: string]: number }
}

export interface MatchReport {
  id: number
  title: string
  company: string
  jd_content: string
  resume_name: string
  score: number
  result_detail: string
  created_at: string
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

export interface ChatSession {
  id: number
  title: string
  role: string
  context_type: string
  context_id: number | null
  summary: string
  summary_upto: number
  created_at: string
}

export interface ChatMessage {
  id: number
  session_id: number
  role: string
  content: string
  created_at: string
}

export interface OptimizeResult {
  optimized_content: string
  changes: string[]
}

export interface PlanItem {
  topic: string
  detail: string
  resources: string
  done?: boolean
}

export interface LearningPlan {
  title: string
  items: PlanItem[]
}

export interface LearningPlanRecord {
  id: number
  title: string
  items: string
  status: string
  created_at: string
}

export interface OfferRatingResult {
  score: number
  dimensions: { [key: string]: number }
  reason: string
  pros: string[]
  cons: string[]
}

export interface SearchResult {
  title: string
  url: string
  content: string
  score?: number
}

export interface OfferRatingRecord {
  id: number
  company: string
  title: string
  salary: string
  jd: string
  score: number
  dimensions: string
  reason: string
  pros: string
  cons: string
  sources: string
  created_at: string
}

export interface ResumeRatingResult {
  score: number
  dimensions: { [key: string]: number }
  summary: string
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
}

// ==================== AI 模拟面试 ====================

export interface JD {
  id: number
  company: string
  title: string
  description: string
  source: string
  created_at: string
}

export interface InterviewerType {
  id: string
  name: string
  persona: string
  unlimitedProbe: boolean
}

export interface InterviewerTone {
  id: string
  name: string
  persona: string
}

export interface InterviewOutlineItem {
  question: string
  probe_points: string[]
}

export interface InterviewReportQuestion {
  question: string
  answer_original: string
  answer_summary: string
  score: number
  is_answered_well: boolean
  why_not_well: string
  analysis: string
  standard_answer: string
}

export interface InterviewReport {
  overall_score: number
  overall_comment: string
  strengths: string[]
  weaknesses: string[]
  questions: InterviewReportQuestion[]
  suggestions: string[]
  interview_notes: string
}

export interface MockInterviewRecord {
  id: number
  title: string
  direction: string
  style: string
  resume_text: string
  jd_text: string
  transcript: string
  report_markdown: string
  score: number
  created_at: string
}
