import { useEffect, useState } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Space,
  Popconfirm,
  message,
  Select,
  Rate,
  Tag,
  Typography,
  Alert,
  Divider,
  Spin
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { InterviewRecord, InterviewRecordAnalysis } from '../types'

const { Paragraph } = Typography

const ROUNDS = ['一面', '二面', '三面', 'HR面', '技术终面', '笔试']

function Records(): JSX.Element {
  const [list, setList] = useState<InterviewRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<InterviewRecord | null>(null)
  const [detail, setDetail] = useState<InterviewRecord | null>(null)
  const [form] = Form.useForm()

  // AI 分析相关
  const [analyzing, setAnalyzing] = useState<InterviewRecord | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisResult, setAnalysisResult] = useState<InterviewRecordAnalysis | null>(null)
  const [analysisError, setAnalysisError] = useState('')

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('interview_records')) as InterviewRecord[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = (): void => {
    setEditing(null)
    form.resetFields()
    setModalOpen(true)
  }

  const openEdit = (r: InterviewRecord): void => {
    setEditing(r)
    form.setFieldsValue(r)
    setModalOpen(true)
  }

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields()
    if (editing) {
      await window.api.db.update('interview_records', editing.id, values)
      message.success('已更新')
    } else {
      await window.api.db.insert('interview_records', values)
      message.success('已保存')
    }
    setModalOpen(false)
    load()
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('interview_records', id)
    message.success('已删除')
    load()
  }

  const parseSaved = (raw: string): InterviewRecordAnalysis | null => {
    if (!raw) return null
    try {
      return JSON.parse(raw) as InterviewRecordAnalysis
    } catch {
      return null
    }
  }

  const runAnalysis = async (record: InterviewRecord): Promise<void> => {
    setAnalysisLoading(true)
    setAnalysisError('')
    setAnalysisResult(null)
    try {
      setAnalysisResult(
        await window.api.ai.analyzeRecord({
          company: record.company,
          round: record.round,
          questions: record.questions,
          feedback: record.feedback,
          improvement: record.improvement,
          score: record.score
        })
      )
    } catch (e) {
      setAnalysisError((e as Error).message)
    } finally {
      setAnalysisLoading(false)
    }
  }

  const openAnalyze = (record: InterviewRecord): void => {
    setAnalyzing(record)
    setAnalysisError('')
    // 已有保存的分析则直接加载，不再自动重跑
    const saved = parseSaved(record.analysis)
    if (saved) {
      setAnalysisResult(saved)
    } else {
      runAnalysis(record)
    }
  }

  const reAnalyze = (): void => {
    if (!analyzing) return
    runAnalysis(analyzing)
  }

  const saveAnalysis = async (): Promise<void> => {
    if (!analyzing || !analysisResult) return
    await window.api.db.update('interview_records', analyzing.id, {
      analysis: JSON.stringify(analysisResult)
    })
    message.success('分析已保存')
    setAnalyzing({ ...analyzing, analysis: JSON.stringify(analysisResult) })
    load()
  }

  const columns: ColumnsType<InterviewRecord> = [
    { title: '公司', dataIndex: 'company' },
    { title: '轮次', dataIndex: 'round', width: 100 },
    { title: '日期', dataIndex: 'date', width: 120 },
    {
      title: '自评',
      dataIndex: 'score',
      width: 160,
      render: (s: number) => <Rate disabled value={s} />
    },
    {
      title: '分析',
      width: 90,
      render: (_: unknown, r: InterviewRecord) => (r.analysis ? <Tag color="green">已分析</Tag> : '-')
    },
    {
      title: '操作',
      width: 240,
      render: (_: unknown, r: InterviewRecord) => (
        <Space>
          <a onClick={() => setDetail(r)}>详情</a>
          <a onClick={() => openAnalyze(r)}>AI分析</a>
          <a onClick={() => openEdit(r)}>编辑</a>
          <Popconfirm title="确认删除？" onConfirm={() => onRemove(r.id)}>
            <a style={{ color: '#ff4d4f' }}>删除</a>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>面试记录</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          记录面试
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} />

      <Modal
        title={editing ? '编辑面试记录' : '记录面试'}
        open={modalOpen}
        onOk={onSave}
        onCancel={() => setModalOpen(false)}
        width={640}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="company" label="公司" rules={[{ required: true, message: '请输入公司名' }]}>
            <Input placeholder="如：字节跳动" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="round" label="轮次">
              <Select options={ROUNDS.map((r) => ({ value: r, label: r }))} style={{ width: 140 }} />
            </Form.Item>
            <Form.Item name="date" label="日期">
              <Input placeholder="2026-08-15" style={{ width: 160 }} />
            </Form.Item>
            <Form.Item
              name="score"
              label="自评打分"
              rules={[
                {
                  validator: (_, v) =>
                    typeof v === 'number' && v >= 1
                      ? Promise.resolve()
                      : Promise.reject(new Error('请打分'))
                }
              ]}
            >
              <Rate />
            </Form.Item>
          </Space>
          <Form.Item name="questions" label="被问的问题">
            <Input.TextArea rows={4} placeholder="面试官问了什么题" />
          </Form.Item>
          <Form.Item name="feedback" label="面试反馈">
            <Input.TextArea rows={3} placeholder="面试官的评价 / 自己的表现" />
          </Form.Item>
          <Form.Item name="improvement" label="待改进点">
            <Input.TextArea rows={3} placeholder="下次要改进的地方" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${detail?.company ?? ''} ${detail?.round ?? ''}`}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
        width={640}
      >
        {detail && (
          <div>
            <p>
              <b>被问的问题：</b>
            </p>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{detail.questions || '（未记录）'}</pre>
            <p>
              <b>面试反馈：</b>
            </p>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{detail.feedback || '（未记录）'}</pre>
            <p>
              <b>待改进：</b>
            </p>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{detail.improvement || '（未记录）'}</pre>
          </div>
        )}
      </Modal>

      <Modal
        title={`AI 复盘：${analyzing?.company ?? ''} ${analyzing?.round ?? ''}`}
        open={!!analyzing}
        onCancel={() => setAnalyzing(null)}
        footer={null}
        width={720}
      >
        <Space style={{ marginBottom: 16 }}>
          <Button onClick={reAnalyze} loading={analysisLoading}>
            重新分析
          </Button>
          <Button type="primary" onClick={saveAnalysis} disabled={!analysisResult || analysisLoading}>
            保存分析
          </Button>
        </Space>

        {analysisError && <Alert type="error" message={analysisError} showIcon style={{ marginBottom: 16 }} />}

        <Spin spinning={analysisLoading}>
          {analysisResult && (
            <div>
              <Paragraph strong>📌 复盘总结</Paragraph>
              <Paragraph>{analysisResult.summary}</Paragraph>

              <Divider />

              <Paragraph strong>✅ 亮点</Paragraph>
              {analysisResult.strengths.map((s, i) => (
                <Paragraph key={i}>
                  {i + 1}. {s}
                </Paragraph>
              ))}

              <Divider />

              <Paragraph strong>⚠️ 不足</Paragraph>
              {analysisResult.weaknesses.map((s, i) => (
                <Paragraph key={i}>
                  {i + 1}. {s}
                </Paragraph>
              ))}

              <Divider />

              <Paragraph strong>📝 改进建议</Paragraph>
              {analysisResult.suggestions.map((s, i) => (
                <Paragraph key={i}>
                  {i + 1}. {s}
                </Paragraph>
              ))}
            </div>
          )}
        </Spin>
      </Modal>
    </div>
  )
}

export default Records
