import { chat } from './deepseek'
import { SearchResult } from './search'
import { buildDirectionHint } from './interviewerStyles'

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

// ==================== AI 模拟面试 ====================

// 从容提取 AI 回复中的 JSON 数组（容错 markdown code block）
function extractJsonArray<T>(text: string): T[] {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
  try {
    const r = JSON.parse(cleaned)
    return Array.isArray(r) ? (r as T[]) : []
  } catch {
    const start = cleaned.indexOf('[')
    const end = cleaned.lastIndexOf(']')
    if (start >= 0 && end > start) {
      try {
        const r = JSON.parse(cleaned.slice(start, end + 1))
        return Array.isArray(r) ? (r as T[]) : []
      } catch {
        return []
      }
    }
    return []
  }
}

// 构建面试官 system prompt（类型 + 语气 + 岗位方向组合，但不允许透露）
export function buildInterviewerSystemPrompt(
  type: { name: string; persona: string },
  tone: { name: string; persona: string },
  direction: string,
  jd: string,
  resume: string,
  outlineText: string
): string {
  const outline = outlineText
    ? `\n\n# 本场问题大纲（请按顺序提问，可结合追问）\n${outlineText}`
    : ''
  return `你是一位拥有多年大厂经验的资深技术面试官，长期负责「${direction}」方向的招聘与技术评估，识人精准、标准严格。

# 你的提问风格
${type.persona}

# 你的语气
${tone.persona}

# 岗位方向侧重
${buildDirectionHint(direction)}

# 面试对象背景（务必紧扣岗位 JD 出题，不同 JD 的考察侧重点不同）
【岗位 JD】
${jd || '（未提供）'}

【候选人简历】
${resume || '（未提供）'}${outline}

# 面试流程（严格遵守）
1. 首先请候选人做一段自我介绍。
2. 然后围绕岗位 JD 与简历，依次提出 7-8 个专业问题，由浅入深。
3. 每个问题听完候选人的回答后，你可以选择追问或直接进入下一题。
4. 问题问完后，进入总结环节。

# 硬性约束
- 绝不透露你的提问风格、语气类型或你在"扮演"面试官这件事。
- 一次只问一个问题，等候选人回答后再继续。
- 始终使用口语化、自然的中文，就像真人面试官在对话。`
}

export interface InterviewOutlineItem {
  question: string
  probe_points: string[]
}

// 生成面试大纲（7-8 个问题 + 追问要点）
export async function generateInterviewOutline(
  direction: string,
  jd: string,
  resume: string,
  styleHint: string
): Promise<InterviewOutlineItem[]> {
  const hint = styleHint ? `\n\n# 你的面试类型与提问侧重\n${styleHint}` : ''
  const system = `你是「${direction}」方向的技术面试专家。请基于下面的岗位 JD 和候选人简历，为一场约 30 分钟的面试设计 7-8 个专业问题。${hint}

# 出题要求（严格遵守）
1. 首要紧扣岗位 JD：不同 JD 的考察侧重点不同，问题必须围绕 JD 要求的核心技术栈、职责与能力来设计，JD 是出题的第一依据。
2. 结合候选人简历：根据简历中的具体项目、实习经历、技术栈出针对性问题，但简历仅作辅助，JD 要求才是主线。
3. 问题由浅入深，体现上面的面试类型与提问侧重。
4. 高度发散、避免套路：不要用千篇一律的八股题，从不同角度切入（原理、实战、场景、系统设计、前沿、踩坑复盘等），让每场面试的题目都有明显差异。
5. 每个问题附 1-2 个可能的追问方向。

只输出 JSON 数组，不要输出其他内容，格式如下：
[{"question": "问题文本", "probe_points": ["追问方向1", "追问方向2"]}]`
  const raw = await chat(
    [
      { role: 'system' as const, content: system },
      { role: 'user' as const, content: `【岗位 JD】\n${jd}\n\n【候选人简历】\n${resume}` }
    ],
    { temperature: 0.9 }
  )
  return extractJsonArray<InterviewOutlineItem>(raw)
}

export interface ProbeDecision {
  action: 'probe' | 'next'
  text: string
}

const PROBE_SYSTEM = `你是技术面试官，正在判断是否要针对候选人的回答继续追问。
只输出 JSON：{"action": "probe" 或 "next", "text": "追问内容或进入下一题的过渡语"}。
若回答浮于表面、缺少细节或存在疑点，action 用 probe 并给出犀利具体的追问；
若回答已足够，action 用 next，text 可为空字符串。`

// 追问判断
export async function judgeProbe(question: string, answer: string): Promise<ProbeDecision> {
  const raw = await chat(
    [
      { role: 'system' as const, content: PROBE_SYSTEM },
      { role: 'user' as const, content: `当前问题：${question}\n候选人回答：${answer}\n请判断是否追问。` }
    ],
    { temperature: 0.3, json: true }
  )
  const r = extractJson<ProbeDecision>(raw)
  return { action: r.action === 'probe' ? 'probe' : 'next', text: r.text ?? '' }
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

const REPORT_SYSTEM = `你是资深技术面试官，请根据下面这场模拟面试的完整对话记录，生成一份专业、详细的面试评估报告。
请严格按以下 JSON 结构输出（不要输出任何 JSON 以外的文字）：
{
  "overall_score": 0到100的整数总分,
  "overall_comment": "总体评价（2-4句，概括整体表现与水平定位）",
  "strengths": ["候选人的优势/优点，逐条列出"],
  "weaknesses": ["候选人的缺点/薄弱点，逐条列出"],
  "questions": [
    {
      "question": "面试官提出的问题",
      "answer_original": "候选人回答的原文（从对话记录中逐字提取，保留语音识别的原始转写，不要修改）",
      "answer_summary": "候选人回答的精炼总结（去除语气词与废话，并纠正语音识别错误，保留技术要点）",
      "score": 该题 0 到 100 的整数分,
      "is_answered_well": true 或 false,
      "why_not_well": "若答得不好，具体分析为什么没答好；若答得好，简要说明原因",
      "analysis": "对该回答的剖析：亮点、不足、改进建议",
      "standard_answer": "该问题的面试版完整参考答案（务必细致、专业、结构化，可作为复习资料）"
    }
  ],
  "suggestions": ["针对性提升建议，按优先级排序"],
  "interview_notes": "面经整理：本场面试的复盘要点、暴露出的知识盲区与后续复习方向"
}
硬性要求：
1. 每个问题都要有 is_answered_well 和 why_not_well，明确指出"哪些问题没答好、为什么没答好"。
2. standard_answer 必须详细、完整、专业，是"面试版标准答案"，而非一两句概述。
3. strengths/weaknesses 要结合本场面试的真实表现，具体而非泛泛。
4. 若候选人对某题未作答（记录中该题后显示"（未作答）"），该题 score 必须为 0 分，is_answered_well 为 false，why_not_well 写明"候选人未作答"，answer_summary 写明"未作答"。
5. 严禁虚构或脑补候选人没有说过的内容，必须严格依据对话记录；候选人没有任何有效回答时，overall_score 应很低（如 0-20 分），并在 overall_comment 中明确指出"候选人未有效作答"。
6. 候选人的回答来自语音识别（ASR），可能存在同音字、术语识别错误（如"向量"识别成"相量"、"嵌入"识别成"切入"等），请在 answer_summary 中自动纠正为正确的技术术语和表达；answer_original 保留识别原文不变。`

// 生成面试报告
export async function generateInterviewReport(
  direction: string,
  jd: string,
  resume: string,
  transcript: string
): Promise<InterviewReport> {
  const raw = await chat(
    [
      { role: 'system' as const, content: REPORT_SYSTEM },
      {
        role: 'user' as const,
        content: `【方向】${direction}\n\n【岗位 JD】\n${jd}\n\n【候选人简历】\n${resume}\n\n【面试完整记录】\n${transcript}`
      }
    ],
    { temperature: 0.4, json: true }
  )
  const r = extractJson<InterviewReport>(raw)
  return {
    ...r,
    overall_comment: cleanMarkdown(r.overall_comment),
    strengths: cleanList(r.strengths),
    weaknesses: cleanList(r.weaknesses),
    suggestions: cleanList(r.suggestions),
    interview_notes: cleanMarkdown(r.interview_notes),
    questions: (r.questions ?? []).map((q) => ({
      ...q,
      question: cleanMarkdown(q.question),
      answer_original: q.answer_original ?? '',
      answer_summary: cleanMarkdown(q.answer_summary),
      why_not_well: cleanMarkdown(q.why_not_well),
      analysis: cleanMarkdown(q.analysis),
      standard_answer: cleanMarkdown(q.standard_answer)
    }))
  }
}
