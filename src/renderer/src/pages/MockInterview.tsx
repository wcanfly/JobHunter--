import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Select, Spin, message, Space, Tag, Card, Alert, Input } from 'antd'
import { SoundOutlined, StopOutlined } from '@ant-design/icons'
import Avatar from '../components/Avatar'
import { startRecording, playAudioBase64 } from '../lib/audio'
import type { Resume, MatchReport, InterviewerType, InterviewerTone, InterviewOutlineItem, InterviewReport } from '../types'

type Phase = 'setup' | 'preparing' | 'speaking' | 'thinking' | 'listening' | 'judging' | 'reporting'

const THINK_SECONDS = 10
const DIRECTIONS = ['AI开发', 'AI全栈', '算法', '产品', '其他职能']

// 面试官音色（与主进程一致，每场随机选一个并整场固定）
const VOICES = ['longxiaochun_v2', 'longwan_v2', 'longyumi_v2']

function MockInterview(): JSX.Element {
  const navigate = useNavigate()

  // 设置
  const [resumes, setResumes] = useState<Resume[]>([])
  const [jdReports, setJdReports] = useState<MatchReport[]>([])
  const [resumeId, setResumeId] = useState<number>()
  const [jdText, setJdText] = useState('')
  const [direction, setDirection] = useState('AI全栈')

  // 面试状态
  const [phase, setPhase] = useState<Phase>('setup')
  const [aiText, setAiText] = useState('')
  const [userText, setUserText] = useState('')
  const [thinkLeft, setThinkLeft] = useState(0)
  const [mouthOpen, setMouthOpen] = useState(0)
  const [styleName, setStyleName] = useState('')

  // 面试数据（ref，避免闭包问题）
  const messagesRef = useRef<{ role: string; content: string }[]>([])
  const transcriptRef = useRef<string[]>([])
  const voiceRef = useRef('')
  const endRequestedRef = useRef(false)
  const answerResolveRef = useRef<(() => void) | null>(null)
  const stopRecordingRef = useRef<(() => void) | null>(null)
  const asrIdRef = useRef('')
  const answerPartsRef = useRef<string[]>([])
  const thinkTimersRef = useRef<number[]>([])

  useEffect(() => {
    void (async () => {
      setResumes((await window.api.db.list('resumes')) as Resume[])
      setJdReports((await window.api.db.list('match_reports')) as MatchReport[])
    })()
  }, [])

  const clearThinkTimers = (): void => {
    thinkTimersRef.current.forEach((t) => window.clearTimeout(t))
    thinkTimersRef.current = []
  }

  // 面试官说话：TTS 合成 + 播放 + 字幕 + 口型
  const speak = async (text: string): Promise<void> => {
    setAiText(text)
    setPhase('speaking')
    transcriptRef.current.push(`面试官：${text}`)
    const mouthTimer = window.setInterval(() => {
      setMouthOpen(Math.random() * 0.8 + 0.2)
    }, 130)
    try {
      const base64 = await window.api.speech.tts(text, voiceRef.current)
      await playAudioBase64(base64)
    } catch (e) {
      console.error('TTS 合成失败:', e)
      await new Promise((r) => setTimeout(r, 1200))
    } finally {
      window.clearInterval(mouthTimer)
      setMouthOpen(0)
    }
  }

  // 监听用户回答：录音 + ASR + 思考倒计时，等「回答完成」按钮
  const listenAnswer = (): Promise<string> => {
    return new Promise((resolve) => {
      answerPartsRef.current = []
      setUserText('')
      setPhase('thinking')
      setThinkLeft(THINK_SECONDS)

      let asrId = ''
      let stopRec = (): void => {}

      void (async () => {
        try {
          asrId = await window.api.speech.asrStart()
          asrIdRef.current = asrId
          stopRec = await startRecording((pcm) => window.api.speech.asrSendAudio(asrId, pcm))
          stopRecordingRef.current = stopRec
        } catch (e) {
          message.error('录音失败：' + (e as Error).message)
          resolve('')
          return
        }

        const offResult = window.api.speech.asrOnResult(({ id, text, isFinal }) => {
          if (id !== asrId) return
          if (isFinal) {
            answerPartsRef.current.push(text)
            setUserText(answerPartsRef.current.join(''))
          } else {
            setUserText(answerPartsRef.current.join('') + text)
          }
        })
        const offError = window.api.speech.asrOnError(({ id, message: msg }) => {
          if (id === asrId) console.warn('ASR:', msg)
        })

        // 思考倒计时
        const timers: number[] = []
        for (let i = 1; i <= THINK_SECONDS; i++) {
          timers.push(
            window.setTimeout(() => {
              setThinkLeft(THINK_SECONDS - i)
              if (i === THINK_SECONDS) setPhase('listening')
            }, i * 1000)
          )
        }
        thinkTimersRef.current = timers

        answerResolveRef.current = () => {
          clearThinkTimers()
          offResult()
          offError()
          stopRec()
          window.api.speech.asrStop(asrId)
          setPhase('judging')
          resolve(answerPartsRef.current.join(''))
        }
      })()
    })
  }

  const onAnswerDone = (): void => {
    const resolve = answerResolveRef.current
    answerResolveRef.current = null
    if (resolve) resolve()
  }

  const endInterview = (): void => {
    endRequestedRef.current = true
    const resolve = answerResolveRef.current
    answerResolveRef.current = null
    if (resolve) resolve()
  }

  const chatOnce = async (content: string): Promise<string> => {
    return window.api.ai.chat([...messagesRef.current, { role: 'user', content }])
  }

  const startInterview = async (): Promise<void> => {
    const resume = resumes.find((r) => r.id === resumeId)
    if (!resume?.content) {
      message.warning('请选择一份简历')
      return
    }
    if (!jdText.trim()) {
      message.warning('请填写岗位 JD')
      return
    }

    messagesRef.current = []
    transcriptRef.current = []
    endRequestedRef.current = false
    setPhase('preparing')

    try {
      // 1. 随机抽取面试官类型 + 语气
      const types = (await window.api.interview.types()) as InterviewerType[]
      const tones = (await window.api.interview.tones()) as InterviewerTone[]
      const type = types[Math.floor(Math.random() * types.length)]
      const tone = tones[Math.floor(Math.random() * tones.length)]
      voiceRef.current = VOICES[Math.floor(Math.random() * VOICES.length)]
      setStyleName(`${type.name} · ${tone.name}`)

      // 2. 生成面试大纲
      const outline = (await window.api.interview.outline({
        direction,
        jd: jdText,
        resume: resume.content,
        styleHint: `提问类型「${type.name}」：${type.persona}\n语气「${tone.name}」：${tone.persona}`
      })) as InterviewOutlineItem[]
      const outlineText = outline.map((o, i) => `${i + 1}. ${o.question}`).join('\n')

      // 3. 构建 system prompt
      const systemPrompt = await window.api.interview.systemPrompt({
        type,
        tone,
        direction,
        jd: jdText,
        resume: resume.content,
        outlineText
      })
      messagesRef.current = [{ role: 'system', content: systemPrompt }]

      // 4. 开场白
      const opening = await chatOnce('请开始面试，先请候选人做自我介绍。')
      await speak(opening)
      messagesRef.current.push({ role: 'assistant', content: opening })

      // 5. 自我介绍
      const intro = await listenAnswer()
      transcriptRef.current.push(`候选人：${intro || '（未作答）'}`)
      messagesRef.current.push({ role: 'user', content: intro || '（候选人未作答）' })
      if (endRequestedRef.current) throw new Error('__END__')

      // 6. 逐个问题
      for (const item of outline) {
        if (endRequestedRef.current) break
        await speak(item.question)
        messagesRef.current.push({ role: 'assistant', content: item.question })

        let answer = await listenAnswer()
        transcriptRef.current.push(`候选人：${answer || '（未作答）'}`)
        answer = answer || '（候选人未作答）'
        messagesRef.current.push({ role: 'user', content: answer })
        if (endRequestedRef.current) break

        // 追问判断（深度追问类不限次数，其他最多 2 次）
        const maxProbe = type.unlimitedProbe ? 99 : 2
        for (let p = 0; p < maxProbe; p++) {
          if (endRequestedRef.current) break
          const decision = await window.api.interview.judgeProbe(item.question, answer)
          if (decision.action === 'probe' && decision.text) {
            await speak(decision.text)
            messagesRef.current.push({ role: 'assistant', content: decision.text })
            const a2 = await listenAnswer()
            transcriptRef.current.push(`候选人：${a2 || '（未作答）'}`)
            answer = a2 || '（候选人未作答）'
            messagesRef.current.push({ role: 'user', content: answer })
          } else {
            break
          }
        }
      }

      // 7. 结束语（若未提前结束）
      if (!endRequestedRef.current) {
        const closing = await chatOnce('问题已问完，请给出结束语。')
        await speak(closing)
      }

      // 8. 生成报告
      setPhase('reporting')
      const transcriptText = transcriptRef.current.join('\n')
      const report = (await window.api.interview.report({
        direction,
        jd: jdText,
        resume: resume.content,
        transcript: transcriptText
      })) as unknown as InterviewReport

      // 9. 跳到报告保存页
      navigate('/mock-interview-report', {
        state: {
          report,
          direction,
          styleName,
          resumeText: resume.content,
          jdText,
          transcript: transcriptText
        }
      })
    } catch (e) {
      if ((e as Error).message === '__END__') {
        // 提前结束，同样生成报告
        setPhase('reporting')
        const transcriptText = transcriptRef.current.join('\n')
        const report = (await window.api.interview.report({
          direction,
          jd: jdText,
          resume: resume.content,
          transcript: transcriptText
        })) as unknown as InterviewReport
        navigate('/mock-interview-report', {
          state: {
            report,
            direction,
            styleName: styleName || '未知',
            resumeText: resume.content,
            jdText,
            transcript: transcriptText
          }
        })
        return
      }
      message.error('面试出错：' + (e as Error).message)
      setPhase('setup')
    }
  }

  // ---------- 渲染 ----------
  if (phase === 'setup') {
    return (
      <div>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>AI 模拟面试</span>
        </div>
        <Card style={{ maxWidth: 640 }}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div>
              <div style={{ marginBottom: 6, color: '#666' }}>选择简历</div>
              <Select
                style={{ width: '100%' }}
                placeholder="选择一份简历"
                value={resumeId}
                onChange={setResumeId}
                options={resumes.map((r) => ({ value: r.id, label: r.name }))}
              />
            </div>
            <div>
              <div style={{ marginBottom: 6, color: '#666' }}>岗位 JD</div>
              <Select
                style={{ width: '100%', marginBottom: 8 }}
                placeholder="从历史 JD 匹配记录选择（可选）"
                allowClear
                onChange={(id: number) => {
                  const r = jdReports.find((x) => x.id === id)
                  if (r) setJdText(r.jd_content)
                }}
                options={jdReports.map((r) => ({ value: r.id, label: r.title || `JD #${r.id}` }))}
              />
              <Input.TextArea
                rows={6}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="粘贴岗位 JD（职位描述），或从上方历史记录选择"
              />
            </div>
            <div>
              <div style={{ marginBottom: 6, color: '#666' }}>求职方向</div>
              <Select
                style={{ width: '100%' }}
                value={direction}
                onChange={setDirection}
                options={DIRECTIONS.map((d) => ({ value: d, label: d }))}
              />
            </div>
            <Alert
              type="info"
              showIcon
              message="语音面试流程：面试官提问 → 思考 10 秒 → 语音回答 → 点击「回答完成」→ 面试官继续。请提前在「设置」中填写 DeepSeek 和阿里云 DashScope Key。"
            />
            <Button type="primary" size="large" block icon={<SoundOutlined />} onClick={startInterview}>
              开始面试
            </Button>
          </Space>
        </Card>
      </div>
    )
  }

  const listening = phase === 'thinking' || phase === 'listening'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>AI 模拟面试</span>
        <Space>
          {phase === 'reporting' && <Tag color="processing">生成报告中…</Tag>}
          {styleName && <Tag color="purple">{styleName}</Tag>}
        </Space>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          minHeight: 0,
          maxWidth: 760,
          width: '100%',
          margin: '0 auto'
        }}
      >
        {/* 数字人（居中） */}
        <div style={{ flexShrink: 0, width: '100%', display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
          <Avatar mouthOpen={mouthOpen} speaking={phase === 'speaking'} />
        </div>

        {/* 字幕（数字人下方） */}
        <div
          style={{
            flex: 1,
            width: '100%',
            background: '#fff',
            borderRadius: 12,
            border: '1px solid #f0f0f0',
            padding: 16,
            overflow: 'auto',
            minHeight: 0
          }}
        >
          {phase === 'preparing' ? (
            <div style={{ textAlign: 'center', paddingTop: 40 }}>
              <Spin />
              <p style={{ color: '#999', marginTop: 12 }}>正在准备面试（生成问题大纲）…</p>
            </div>
          ) : phase === 'reporting' ? (
            <div style={{ textAlign: 'center', paddingTop: 40 }}>
              <Spin size="large" />
              <p style={{ color: '#999', marginTop: 12 }}>正在生成面试报告…</p>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 12, color: '#999', fontSize: 13 }}>面试官：</div>
              <div style={{ fontSize: 16, lineHeight: 1.6, marginBottom: 20 }}>{aiText}</div>
              {userText && (
                <>
                  <div style={{ marginBottom: 8, color: '#2f54eb', fontSize: 13 }}>你的回答：</div>
                  <div style={{ fontSize: 14, color: '#2f54eb', lineHeight: 1.6 }}>{userText}</div>
                </>
              )}
            </>
          )}
        </div>

        {/* 状态 + 操作 */}
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, color: '#666', fontSize: 14 }}>
            {listening && thinkLeft > 0
              ? `思考时间 ${thinkLeft} 秒…`
              : listening
                ? '请回答，完成后点击「回答完成」'
                : phase === 'speaking'
                  ? '面试官正在说话…'
                  : phase === 'judging'
                    ? '正在分析你的回答…'
                    : ''}
          </div>
          <Button
            type="primary"
            size="large"
            icon={<SoundOutlined />}
            disabled={!listening}
            onClick={onAnswerDone}
          >
            回答完成
          </Button>
          <Button danger icon={<StopOutlined />} onClick={endInterview}>
            结束面试
          </Button>
        </div>
      </div>
    </div>
  )
}

export default MockInterview
