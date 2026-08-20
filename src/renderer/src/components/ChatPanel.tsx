import { useEffect, useRef, useState } from 'react'
import { Button, Modal, Form, Select, Input, message, Empty, Popconfirm, Space } from 'antd'
import { PlusOutlined, SendOutlined, DeleteOutlined } from '@ant-design/icons'
import { ChatSession, ChatMessage } from '../types'
import ReactMarkdown from 'react-markdown'
import remarkBreaks from 'remark-breaks'

const ROLES = [
  { value: 'interviewer', label: '面试官（AI岗）' },
  { value: 'resume', label: '简历顾问' },
  { value: 'tutor', label: '技术导师' },
  { value: 'general', label: '通用助手' }
]

const ROLE_TAG: Record<string, string> = {
  interviewer: '面试官',
  resume: '简历顾问',
  tutor: '技术导师',
  general: '通用'
}

const ROLE_SYSTEM: Record<string, string> = {
  interviewer:
    '你是一名资深的 AI 应用/全栈开发面试官。请基于候选人的简历和经历进行模拟面试：一次只问一个问题，追问细节，考察深度，面试结束时给出点评和改进建议。',
  resume:
    '你是一名简历优化专家，擅长用 STAR 法则改写项目经历、突出量化成果、对齐岗位 JD 关键词，帮助候选人通过简历筛选。',
  tutor:
    '你是一名技术导师，擅长把复杂技术概念（LLM/RAG/Agent/Transformer/微调/向量检索等）讲得清晰透彻，帮助候选人查漏补缺。',
  general: '你是一名友好的求职助手，请准确、简洁地回答用户的问题。'
}

const CONTEXT_OPTIONS = [
  { value: '', label: '无上下文' },
  { value: 'resumes', label: '简历' },
  { value: 'interviews', label: '面经' },
  { value: 'jds', label: 'JD' }
]

const CONTEXT_FIELD: Record<string, string> = {
  resumes: 'content',
  interviews: 'content',
  jds: 'description'
}

const CONTEXT_LABEL: Record<string, string> = {
  resumes: '简历',
  interviews: '面经',
  jds: 'JD'
}

// 对话摘要压缩：历史超过该条数后，把较早消息压缩成摘要，仅保留最近这些条原文
const RECENT_WINDOW = 20

function ChatPanel(): JSX.Element {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [ctxItems, setCtxItems] = useState<{ value: number; label: string }[]>([])
  const [form] = Form.useForm()
  const bottomRef = useRef<HTMLDivElement>(null)

  const currentSession = sessions.find((s) => s.id === currentId) ?? null

  const loadSessions = async (): Promise<void> => {
    setSessions((await window.api.db.list('chat_sessions')) as ChatSession[])
  }

  const loadMessages = async (sessionId: number): Promise<void> => {
    setMessages((await window.api.db.find('chat_messages', { session_id: sessionId })) as ChatMessage[])
  }

  useEffect(() => {
    loadSessions()
  }, [])

  useEffect(() => {
    if (currentId) loadMessages(currentId)
  }, [currentId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const onCtxTypeChange = async (type: string): Promise<void> => {
    setCtxItems([])
    form.setFieldValue('context_id', undefined)
    if (!type) return
    const rows = await window.api.db.list(type)
    setCtxItems(
      (rows as { id: number; name?: string; title?: string; company?: string }[]).map((r) => ({
        value: r.id,
        label: r.name ?? r.title ?? r.company ?? `#${r.id}`
      }))
    )
  }

  const openNew = (): void => {
    form.resetFields()
    form.setFieldsValue({ role: 'general', context_type: '' })
    setCtxItems([])
    setNewOpen(true)
  }

  const createSession = async (): Promise<void> => {
    const values = await form.validateFields()
    const role = values.role as string
    const id = await window.api.db.insert('chat_sessions', {
      title: `新对话（${ROLE_TAG[role] ?? '通用'}）`,
      role,
      context_type: values.context_type ?? '',
      context_id: values.context_id ?? null
    })
    setNewOpen(false)
    await loadSessions()
    setCurrentId(id)
    setMessages([])
  }

  const removeSession = async (id: number): Promise<void> => {
    const msgs = (await window.api.db.find('chat_messages', { session_id: id })) as ChatMessage[]
    for (const m of msgs) await window.api.db.remove('chat_messages', m.id)
    await window.api.db.remove('chat_sessions', id)
    if (currentId === id) {
      setCurrentId(null)
      setMessages([])
    }
    await loadSessions()
    message.success('已删除')
  }

  const buildSystemPrompt = async (session: ChatSession): Promise<string> => {
    let prompt = ROLE_SYSTEM[session.role] ?? ROLE_SYSTEM.general
    if (session.context_type && session.context_id) {
      const field = CONTEXT_FIELD[session.context_type]
      const ctx = await window.api.db.get(session.context_type, session.context_id)
      const content = ctx?.[field]
      if (content) {
        prompt += `\n\n【参考上下文：${CONTEXT_LABEL[session.context_type] ?? session.context_type}】\n${content}`
      }
    }
    return prompt
  }

  const send = async (): Promise<void> => {
    const text = input.trim()
    if (!text || !currentSession || sending) return
    setInput('')
    const nextMessages = [
      ...messages,
      { id: 0, session_id: currentSession.id, role: 'user', content: text, created_at: '' }
    ]
    setMessages(nextMessages)
    setSending(true)
    // 首次发消息时，自动生成简洁标题（失败不影响对话）
    if (currentSession.title?.startsWith('新对话')) {
      window.api.ai
        .generateTitle(text)
        .then(async (title) => {
          await window.api.db.update('chat_sessions', currentSession.id, { title })
          setSessions((prev) => prev.map((s) => (s.id === currentSession.id ? { ...s, title } : s)))
        })
        .catch(() => {
          /* 标题生成失败静默忽略 */
        })
    }
    try {
      const systemPrompt = await buildSystemPrompt(currentSession)

      // 摘要压缩：历史过长时，把较早消息压缩成摘要，仅保留最近若干条原文
      let summary = currentSession.summary ?? ''
      let apiHistory = nextMessages
      if (nextMessages.length > RECENT_WINDOW) {
        const upto = currentSession.summary_upto ?? 0
        const olderCount = nextMessages.length - RECENT_WINDOW
        if (olderCount > upto) {
          const newOlder = nextMessages
            .slice(upto, olderCount)
            .map((m) => ({ role: m.role, content: m.content }))
          summary = await window.api.ai.summarizeConversation(summary, newOlder)
          await window.api.db.update('chat_sessions', currentSession.id, {
            summary,
            summary_upto: olderCount
          })
          setSessions((prev) =>
            prev.map((s) => (s.id === currentSession.id ? { ...s, summary, summary_upto: olderCount } : s))
          )
        }
        apiHistory = nextMessages.slice(olderCount)
      }

      const chatMessages = [
        {
          role: 'system',
          content: summary ? `${systemPrompt}\n\n【历史对话摘要】\n${summary}` : systemPrompt
        },
        ...apiHistory.map((m) => ({ role: m.role, content: m.content }))
      ]
      // 先持久化 user 消息
      await window.api.db.insert('chat_messages', { session_id: currentSession.id, role: 'user', content: text })
      // 流式接收，逐块更新 assistant 消息
      window.api.ai.chatStream(
        chatMessages,
        (delta) => {
          setMessages((prev) => {
            const last = prev[prev.length - 1]
            if (last && last.role === 'assistant') {
              return [...prev.slice(0, -1), { ...last, content: last.content + delta }]
            }
            return [
              ...prev,
              { id: 0, session_id: currentSession.id, role: 'assistant', content: delta, created_at: '' }
            ]
          })
        },
        async (full) => {
          await window.api.db.insert('chat_messages', {
            session_id: currentSession.id,
            role: 'assistant',
            content: full
          })
          setSending(false)
        },
        (err) => {
          message.error(err)
          setSending(false)
        }
      )
    } catch (e) {
      message.error((e as Error).message)
      setSending(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* 顶部：会话切换 + 操作 */}
      <Space style={{ width: '100%', marginBottom: 12 }} styles={{ item: { flex: 1 } }}>
        <Select
          placeholder="选择对话"
          style={{ flex: 1 }}
          value={currentId ?? undefined}
          onChange={(v) => {
            setCurrentId(v)
            if (!v) setMessages([])
          }}
          options={sessions.map((s) => ({ value: s.id, label: `${s.title}（${ROLE_TAG[s.role] ?? '通用'}）` }))}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openNew} />
        <Popconfirm title="删除当前对话？" onConfirm={() => currentId && removeSession(currentId)}>
          <Button icon={<DeleteOutlined />} disabled={!currentId} />
        </Popconfirm>
      </Space>

      {/* 消息列表 */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 2px' }}>
        {!currentSession ? (
          <Empty description="新建或选择一个对话开始" style={{ marginTop: 60 }} />
        ) : messages.length === 0 ? (
          <Empty description="开始和助手对话吧" style={{ marginTop: 60 }} />
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                marginBottom: 12
              }}
            >
              <div
                style={{
                  maxWidth: '85%',
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: m.role === 'user' ? '#1677ff' : '#f0f0f0',
                  color: m.role === 'user' ? '#fff' : '#333',
                  wordBreak: 'break-word'
                }}
              >
                {m.role === 'assistant' ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkBreaks]}
                    components={{
                      pre: ({ children }) => (
                        <pre
                          style={{
                            background: '#fff',
                            border: '1px solid #eee',
                            padding: '8px 10px',
                            borderRadius: 6,
                            overflow: 'auto',
                            margin: '8px 0'
                          }}
                        >
                          {children}
                        </pre>
                      )
                    }}
                  >
                    {m.content}
                  </ReactMarkdown>
                ) : (
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* 输入框 */}
      <div style={{ display: 'flex', gap: 8, paddingTop: 12 }}>
        <Input.TextArea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={currentSession ? '输入消息，Enter 发送' : '请先新建或选择对话'}
          autoSize={{ minRows: 1, maxRows: 4 }}
          onPressEnter={(e) => {
            if (!e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          disabled={!currentSession}
        />
        <Button type="primary" icon={<SendOutlined />} onClick={send} loading={sending} disabled={!currentSession}>
          发送
        </Button>
      </div>

      {/* 新建会话 Modal */}
      <Modal
        title="新建对话"
        open={newOpen}
        onOk={createSession}
        onCancel={() => setNewOpen(false)}
        width={460}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="role" label="角色">
            <Select options={ROLES} />
          </Form.Item>
          <Form.Item name="context_type" label="附加上下文（可选）">
            <Select options={CONTEXT_OPTIONS} onChange={onCtxTypeChange} />
          </Form.Item>
          <Form.Item name="context_id" label="选择具体内容">
            <Select options={ctxItems} placeholder="先选择上下文类型" allowClear />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default ChatPanel
