import { chat } from './deepseek'
import { SearchResult } from './search'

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

// 从容提取 AI 回复中的 JSON（容错处理 markdown code block / 多余文字）
function extractJson<T>(text: string): T {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T
    }
    throw new Error('AI 返回格式无法解析为 JSON')
  }
}

// 去除 AI 输出中残留的 markdown 符号（* / ** / - 列表 / 编号），让列表项干净
function cleanMarkdown(s: string): string {
  if (!s) return s
  return s
    .replace(/^\s*(?:[-*•·+]\s*|\d+[.、)）]\s*)+/, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s*/, '')
    .trim()
}
function cleanList(list: string[] | undefined): string[] {
  return (list ?? []).map(cleanMarkdown)
}

const MATCH_SYSTEM = `你是资深 AI 应用 / AI 全栈开发岗位的招聘专家，擅长评估候选人与岗位 JD 的匹配度。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "title": "一句话概括这个岗位，格式如「公司名 岗位名」（若JD未给出公司名，则只写岗位名）",
  "score": 0到100的整数匹配总分,
  "summary": "一句话总结匹配情况",
  "matched_skills": ["简历中与JD匹配的技能"],
  "missing_skills": ["JD要求但简历缺失或未体现的技能"],
  "suggestions": ["针对性的改进建议，按优先级排列"],
  "radar": {
    "技能匹配": 0到100整数,
    "经验匹配": 0到100整数,
    "学历匹配": 0到100整数,
    "关键词覆盖": 0到100整数,
    "项目相关度": 0到100整数
  }
}
评估维度需覆盖：编程语言、框架、LLM/RAG/Agent、微调、部署、项目经验、学历背景。`

export async function matchJD(jdText: string, resumeText: string): Promise<MatchResult> {
  const messages = [
    { role: 'system' as const, content: MATCH_SYSTEM },
    {
      role: 'user' as const,
      content: `请评估以下 JD 与简历的匹配度。\n\n【岗位 JD】\n${jdText}\n\n【我的简历】\n${resumeText}`
    }
  ]
  const raw = await chat(messages, { temperature: 0.3, json: true })
  const r = extractJson<MatchResult>(raw)
  return {
    ...r,
    summary: cleanMarkdown(r.summary),
    matched_skills: cleanList(r.matched_skills),
    missing_skills: cleanList(r.missing_skills),
    suggestions: cleanList(r.suggestions)
  }
}

const INTERVIEW_SYSTEM = `你是 AI 应用 / AI 全栈开发方向的面试辅导专家。
请根据面试者提供的面经，总结高频考点，并针对性地生成面试题和简历优化建议。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "summary": "这份面经的核心考点总结（3-5句话）",
  "questions": [
    {
      "category": "题目分类（如 LLM原理/RAG/Agent/微调/项目/算法/系统设计/行为面）",
      "question": "一道基于该面经可能被问的面试题",
      "reference_answer": "参考答案要点"
    }
  ],
  "resume_suggestions": ["根据面经暴露的考察点，反推简历需要补强或突出的地方"]
}
题目数量：8-12道，覆盖面经中的高频点和延展考点。`

export async function analyzeInterview(content: string, resumeText: string): Promise<InterviewAnalysis> {
  const messages = [
    { role: 'system' as const, content: INTERVIEW_SYSTEM },
    {
      role: 'user' as const,
      content: `请分析以下面经。\n\n【面经内容】\n${content}\n\n【我的简历】（用于生成针对性建议，若为空则忽略）\n${resumeText || '（未提供）'}`
    }
  ]
  const raw = await chat(messages, { temperature: 0.5, json: true })
  const r = extractJson<InterviewAnalysis>(raw)
  return {
    ...r,
    summary: cleanMarkdown(r.summary),
    questions: r.questions.map((q) => ({
      ...q,
      category: cleanMarkdown(q.category),
      question: cleanMarkdown(q.question),
      reference_answer: cleanMarkdown(q.reference_answer)
    })),
    resume_suggestions: cleanList(r.resume_suggestions)
  }
}

export interface InterviewRecordAnalysis {
  summary: string
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
}

const RECORD_SYSTEM = `你是 AI 应用 / AI 全栈开发方向的面试复盘教练。根据面试者对自己面试的复盘记录（被问的问题、面试反馈、自评打分），客观评估这场面试的表现。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "summary": "对这场面试表现的整体总结（3-5句话）",
  "strengths": ["本次面试表现好的地方 / 回答到位的点"],
  "weaknesses": ["本次面试暴露的问题 / 没答好的点"],
  "suggestions": ["针对性的、可执行的改进建议，按优先级排列"]
}
要求：基于给出的复盘内容展开，不要凭空捏造；若某字段信息缺失，则从已有信息合理推断并说明。`

export async function analyzeRecord(input: {
  company: string
  round: string
  questions: string
  feedback: string
  improvement: string
  score: number
}): Promise<InterviewRecordAnalysis> {
  const messages = [
    { role: 'system' as const, content: RECORD_SYSTEM },
    {
      role: 'user' as const,
      content: `请复盘以下面试。\n\n【公司】${input.company || '（未填写）'}\n【轮次】${input.round || '（未填写）'}\n【被问的问题】\n${input.questions || '（未记录）'}\n【面试反馈】\n${input.feedback || '（未记录）'}\n【待改进点】\n${input.improvement || '（未记录）'}\n【自评打分】${input.score || 0} 分（满分 5 分）`
    }
  ]
  const raw = await chat(messages, { temperature: 0.5, json: true })
  const r = extractJson<InterviewRecordAnalysis>(raw)
  return {
    ...r,
    summary: cleanMarkdown(r.summary),
    strengths: cleanList(r.strengths),
    weaknesses: cleanList(r.weaknesses),
    suggestions: cleanList(r.suggestions)
  }
}

const SUMMARY_SYSTEM = `你是对话记录压缩助手。请把给定的对话历史压缩成一份简洁摘要，保留以下关键信息，丢弃寒暄与冗余：
1. 用户的核心信息：背景、求职方向、技能、偏好、目标
2. 已讨论的重要结论与决策
3. 用户明确提出的需求或未完成的待办
4. 用户表达过的偏好与约束
请直接输出简洁的中文摘要（3-8 条要点），不要输出 JSON、不要输出任何解释。`

export async function summarizeConversation(
  existingSummary: string,
  messages: { role: string; content: string }[]
): Promise<string> {
  const text = messages
    .map((m) => `${m.role === 'user' ? '用户' : m.role === 'assistant' ? '助手' : m.role}：${m.content}`)
    .join('\n')
  const userContent = existingSummary
    ? `【已有摘要】\n${existingSummary}\n\n【新增对话，请合并进摘要并保持简洁】\n${text}`
    : `【对话内容】\n${text}`
  const raw = await chat(
    [
      { role: 'system' as const, content: SUMMARY_SYSTEM },
      { role: 'user' as const, content: userContent }
    ],
    { temperature: 0.3 }
  )
  return raw.trim()
}

const TITLE_SYSTEM = `你是对话标题生成器。根据用户的第一条消息，生成一个简洁的对话标题（8-16 个字），直接输出标题文本，不要引号、不要解释、不要 markdown。`

export async function generateTitle(firstMessage: string): Promise<string> {
  const raw = await chat(
    [
      { role: 'system' as const, content: TITLE_SYSTEM },
      { role: 'user' as const, content: `请为这条对话起个标题：\n${firstMessage}` }
    ],
    { temperature: 0.3 }
  )
  const title = cleanMarkdown(raw).slice(0, 20).trim()
  return title || '新对话'
}

export interface OptimizeResult {
  optimized_content: string
  changes: string[]
}

const OPTIMIZE_SYSTEM = `你是资深简历优化专家，擅长用 STAR 法则（情境-任务-行动-结果）改写项目经历，突出量化成果、对齐岗位 JD 关键词，提升简历通过率。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "optimized_content": "优化后的完整简历文本",
  "changes": ["逐条说明做了哪些优化，按重要性排列"]
}`

export async function optimizeResume(resumeText: string, jdText: string): Promise<OptimizeResult> {
  const messages = [
    { role: 'system' as const, content: OPTIMIZE_SYSTEM },
    {
      role: 'user' as const,
      content: `请优化以下简历。\n\n【简历】\n${resumeText}\n\n【目标 JD】（若为空则做通用优化）\n${jdText || '（通用优化）'}`
    }
  ]
  const raw = await chat(messages, { temperature: 0.5, json: true })
  return extractJson<OptimizeResult>(raw)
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

const PLAN_SYSTEM = `你是 AI 应用 / AI 全栈开发方向的学习规划师。根据给定的技能差距，制定一份可执行、按优先级和依赖关系排序的学习计划，每个主题给出学习要点和资源建议。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "title": "学习计划标题",
  "items": [
    {"topic": "学习主题", "detail": "学习内容要点", "resources": "推荐资源（官方文档/课程/书籍）"}
  ]
}
条目数量：5-10条，按从基础到进阶排序。`

export async function generatePlan(gapText: string): Promise<LearningPlan> {
  const messages = [
    { role: 'system' as const, content: PLAN_SYSTEM },
    { role: 'user' as const, content: `我需要补强的技能差距如下：\n${gapText}` }
  ]
  const raw = await chat(messages, { temperature: 0.5, json: true })
  const r = extractJson<LearningPlan>(raw)
  return {
    ...r,
    title: cleanMarkdown(r.title),
    items: r.items.map((it) => ({
      ...it,
      topic: cleanMarkdown(it.topic),
      detail: cleanMarkdown(it.detail),
      resources: cleanMarkdown(it.resources)
    }))
  }
}

export interface OfferRatingResult {
  score: number
  dimensions: { [key: string]: number }
  reason: string
  pros: string[]
  cons: string[]
}

const OFFER_SYSTEM = `你是资深求职顾问，擅长评估 offer 和公司的综合性价比。根据公司信息、薪资、岗位 JD 以及网络上的真实评价，给这个 offer 综合打分。
评分维度（各 0-100 整数）：
- 薪资竞争力：对比同岗位市场水平
- 发展空间：技术成长 / 晋升空间
- 加班强度：注意——加班越严重分数越低（轻松 = 高分，996 = 低分）
- 福利待遇：公积金比例 / 房补 / 餐补 / 年假等
- 平台背书：公司知名度 / 跳槽价值

请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "score": 0到100的综合分,
  "dimensions": {"薪资竞争力": 0-100, "发展空间": 0-100, "加班强度": 0-100, "福利待遇": 0-100, "平台背书": 0-100},
  "reason": "综合评估理由（3-5句话，客观，提及关键信息）",
  "pros": ["优点，2-4条"],
  "cons": ["缺点/风险，2-4条"]
}`

export async function rateOffer(input: {
  company: string
  title: string
  salary: string
  jd: string
  searchResults: SearchResult[]
}): Promise<OfferRatingResult> {
  const searchText = input.searchResults
    .map((r) => `- ${r.title}：${r.content}`)
    .join('\n')
  const messages = [
    { role: 'system' as const, content: OFFER_SYSTEM },
    {
      role: 'user' as const,
      content: `请评估这个 offer。\n\n【公司】${input.company}\n【岗位】${input.title}\n【薪资】${input.salary}\n【岗位 JD】${input.jd || '（未提供）'}\n\n【网络评价 / 搜索结果】\n${searchText || '（无搜索结果，请基于已知信息评估）'}`
    }
  ]
  const raw = await chat(messages, { temperature: 0.4, json: true })
  const r = extractJson<OfferRatingResult>(raw)
  return { ...r, reason: cleanMarkdown(r.reason), pros: cleanList(r.pros), cons: cleanList(r.cons) }
}

export interface ResumeRatingResult {
  score: number
  dimensions: { [key: string]: number }
  summary: string
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
}

const RESUME_RATING_SYSTEM = `你是资深简历评审专家，擅长诊断简历的质量并给出可落地的改进意见。
评分维度（各 0-100 整数）：
- 结构完整性：教育/实习/项目/技能等模块是否齐全
- 内容质量：描述是否具体、有深度、体现能力
- 量化成果：是否用数据/指标证明成果
- 关键词优化：是否覆盖目标岗位（AI/全栈）的关键词
- 表达简洁性：是否用 STAR 法则、无废话空话

请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "score": 0到100的简历综合分,
  "dimensions": {"结构完整性": 0-100, "内容质量": 0-100, "量化成果": 0-100, "关键词优化": 0-100, "表达简洁性": 0-100},
  "summary": "一句话总结这份简历的整体水平",
  "strengths": ["简历的优点，2-4条"],
  "weaknesses": ["简历的问题，2-4条"],
  "suggestions": ["具体的改进建议，按优先级排列，3-6条"]
}`

export async function rateResume(resumeText: string): Promise<ResumeRatingResult> {
  const messages = [
    { role: 'system' as const, content: RESUME_RATING_SYSTEM },
    { role: 'user' as const, content: `请给这份简历打分并给出意见。\n\n【简历内容】\n${resumeText}` }
  ]
  const raw = await chat(messages, { temperature: 0.4, json: true })
  const r = extractJson<ResumeRatingResult>(raw)
  return {
    ...r,
    summary: cleanMarkdown(r.summary),
    strengths: cleanList(r.strengths),
    weaknesses: cleanList(r.weaknesses),
    suggestions: cleanList(r.suggestions)
  }
}
