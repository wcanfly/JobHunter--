import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, Input, Space, message, Card, Tag, Divider } from 'antd'
import { SaveOutlined, ExportOutlined, LeftOutlined } from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import remarkBreaks from 'remark-breaks'
import type { InterviewReport as ReportType } from '../types'

interface LocationState {
  report: ReportType
  direction: string
  styleName: string
  resumeText: string
  jdText: string
  transcript: string
}

// 把报告 JSON 转成 Markdown
function formatReportMarkdown(r: ReportType, styleName: string): string {
  const lines: string[] = [
    '# 面试评估报告',
    '',
    `**总分：${r.overall_score ?? '—'} / 100**`,
    '',
    `**总体评价：** ${r.overall_comment ?? '—'}`,
    ''
  ]
  ;(r.questions ?? []).forEach((q, i) => {
    const badge = q.is_answered_well ? '✓ 答得好' : '✗ 没答好'
    lines.push(
      `## 问题 ${i + 1}：${q.question}`,
      '',
      `- **回答原文：** ${q.answer_original || '（未作答）'}`,
      `- **回答总结（已纠正识别）：** ${q.answer_summary}`,
      `- **得分：** ${q.score} / 100　${badge}`,
      q.why_not_well ? `- **为什么：** ${q.why_not_well}` : '',
      `- **剖析：** ${q.analysis}`,
      `- **面试版标准答案：** ${q.standard_answer}`,
      ''
    )
  })
  if (r.strengths?.length) lines.push(`**优势：** ${r.strengths.join('；')}`, '')
  if (r.weaknesses?.length) lines.push(`**缺点：** ${r.weaknesses.join('；')}`, '')
  if (r.suggestions?.length) lines.push(`**建议：** ${r.suggestions.join('；')}`, '')
  if (r.interview_notes) lines.push('## 面经复盘', '', r.interview_notes, '')
  if (styleName) lines.push('', `> 本场面试官类型：${styleName}`)
  return lines.join('\n')
}

function InterviewReport(): JSX.Element {
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as LocationState | null

  const [title, setTitle] = useState('')

  const markdown = useMemo(() => {
    if (!state?.report) return ''
    return formatReportMarkdown(state.report, state.styleName || '')
  }, [state])

  const defaultTitle = useMemo(() => {
    if (!state) return '面试报告'
    const d = new Date()
    const ts = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return `${state.direction || 'AI'}模拟面试_${ts}`
  }, [state])

  if (!state?.report) {
    return (
      <div>
        <p style={{ color: '#999' }}>未找到面试报告。请先完成一场 AI 模拟面试。</p>
        <Button icon={<LeftOutlined />} onClick={() => navigate('/mock-interview')}>
          返回面试
        </Button>
      </div>
    )
  }

  const saveToLibrary = async (): Promise<void> => {
    const finalTitle = title.trim() || defaultTitle
    await window.api.db.insert('interviews', {
      title: finalTitle,
      company: state.direction,
      content: markdown,
      source: 'AI模拟面试'
    })
    message.success('已保存到面经库')
  }

  const exportMarkdown = async (): Promise<void> => {
    const finalTitle = title.trim() || defaultTitle
    const path = await window.api.file.saveMarkdown({
      defaultName: `${finalTitle}.md`,
      content: markdown
    })
    if (path) message.success('已导出：' + path)
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Button icon={<LeftOutlined />} onClick={() => navigate('/mock-interview')}>
            返回
          </Button>
          <span style={{ fontSize: 16, fontWeight: 600 }}>面试报告</span>
          {state.styleName && <Tag color="purple">{state.styleName}</Tag>}
        </Space>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 8, color: '#666' }}>文档名称（可修改）</div>
        <Space.Compact style={{ width: '100%' }}>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={defaultTitle}
            style={{ width: '100%' }}
          />
        </Space.Compact>
        <div style={{ marginTop: 16, display: 'flex', gap: 12 }}>
          <Button type="primary" icon={<SaveOutlined />} onClick={saveToLibrary}>
            保存到面经库
          </Button>
          <Button icon={<ExportOutlined />} onClick={exportMarkdown}>
            导出 Markdown
          </Button>
        </div>
      </Card>

      <Divider />

      <Card>
        <div style={{ lineHeight: 1.7 }}>
          <ReactMarkdown remarkPlugins={[remarkBreaks]}>{markdown}</ReactMarkdown>
        </div>
      </Card>
    </div>
  )
}

export default InterviewReport
