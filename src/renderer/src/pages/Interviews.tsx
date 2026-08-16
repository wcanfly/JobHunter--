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
  Drawer,
  Collapse,
  Tag,
  Typography,
  Alert,
  Select,
  Divider,
  Spin
} from 'antd'
import { PlusOutlined, UploadOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { Interview, Resume, InterviewAnalysis } from '../types'

const { Text, Paragraph } = Typography

function Interviews(): JSX.Element {
  const [list, setList] = useState<Interview[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Interview | null>(null)
  const [detail, setDetail] = useState<Interview | null>(null)
  const [form] = Form.useForm()
  const [importing, setImporting] = useState(false)

  // AI 分析相关
  const [analyzing, setAnalyzing] = useState<Interview | null>(null)
  const [resumes, setResumes] = useState<Resume[]>([])
  const [analysisResumeId, setAnalysisResumeId] = useState<number>()
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisResult, setAnalysisResult] = useState<InterviewAnalysis | null>(null)
  const [analysisError, setAnalysisError] = useState('')

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('interviews')) as Interview[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const importFile = async (): Promise<void> => {
    setImporting(true)
    try {
      const result = await window.api.file.import()
      if (result) {
        form.setFieldValue('content', result.content)
        if (!form.getFieldValue('title')) {
          form.setFieldValue('title', result.name.replace(/\.[^.]+$/, ''))
        }
        message.success('已导入文件内容')
      }
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setImporting(false)
    }
  }

  const openCreate = (): void => {
    setEditing(null)
    form.resetFields()
    setModalOpen(true)
  }

  const openEdit = (r: Interview): void => {
    setEditing(r)
    form.setFieldsValue(r)
    setModalOpen(true)
  }

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields()
    if (editing) {
      await window.api.db.update('interviews', editing.id, values)
      message.success('已更新')
    } else {
      await window.api.db.insert('interviews', values)
      message.success('已保存')
    }
    setModalOpen(false)
    load()
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('interviews', id)
    message.success('已删除')
    load()
  }

  const parseSaved = (raw: string): InterviewAnalysis | null => {
    if (!raw) return null
    try {
      return JSON.parse(raw) as InterviewAnalysis
    } catch {
      return null
    }
  }

  const runAnalysis = async (interview: Interview, resumeContent: string): Promise<void> => {
    setAnalysisLoading(true)
    setAnalysisError('')
    setAnalysisResult(null)
    try {
      setAnalysisResult(await window.api.ai.analyzeInterview(interview.content, resumeContent))
    } catch (e) {
      setAnalysisError((e as Error).message)
    } finally {
      setAnalysisLoading(false)
    }
  }

  const openAnalyze = async (interview: Interview): Promise<void> => {
    setAnalyzing(interview)
    setAnalysisError('')
    const rows = (await window.api.db.list('resumes')) as Resume[]
    setResumes(rows)
    const first = rows.find((r) => r.content)
    setAnalysisResumeId(first?.id)
    // 已有保存的分析则直接加载，不再自动重跑
    const saved = parseSaved(interview.analysis)
    if (saved) {
      setAnalysisResult(saved)
    } else {
      runAnalysis(interview, first?.content ?? '')
    }
  }

  const reAnalyze = (): void => {
    if (!analyzing) return
    const resume = resumes.find((r) => r.id === analysisResumeId)
    runAnalysis(analyzing, resume?.content ?? '')
  }

  const saveAnalysis = async (): Promise<void> => {
    if (!analyzing || !analysisResult) return
    await window.api.db.update('interviews', analyzing.id, {
      analysis: JSON.stringify(analysisResult)
    })
    message.success('分析已保存')
    setAnalyzing({ ...analyzing, analysis: JSON.stringify(analysisResult) })
    load()
  }

  const columns: ColumnsType<Interview> = [
    { title: '公司', dataIndex: 'company', width: 160 },
    { title: '标题', dataIndex: 'title' },
    { title: '来源', dataIndex: 'source', width: 140, render: (s: string) => s || '-' },
    {
      title: '分析',
      width: 90,
      render: (_: unknown, r: Interview) => (r.analysis ? <Tag color="green">已分析</Tag> : '-')
    },
    { title: '录入时间', dataIndex: 'created_at', width: 180 },
    {
      title: '操作',
      width: 240,
      render: (_: unknown, r: Interview) => (
        <Space>
          <a onClick={() => setDetail(r)}>查看</a>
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
        <span style={{ fontSize: 16, fontWeight: 600 }}>面经库</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          录入面经
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} />

      <Modal
        title={editing ? '编辑面经' : '录入面经'}
        open={modalOpen}
        onOk={onSave}
        onCancel={() => setModalOpen(false)}
        width={640}
      >
        <Form form={form} layout="vertical">
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="company" label="公司">
              <Input placeholder="如：字节跳动" style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
              <Input placeholder="如：AI应用开发 一面面经" style={{ width: 280 }} />
            </Form.Item>
          </Space>
          <Form.Item name="source" label="来源">
            <Input placeholder="牛客 / 小红书 / 朋友转述" />
          </Form.Item>
          <Button
            icon={<UploadOutlined />}
            loading={importing}
            onClick={importFile}
            style={{ marginBottom: 8 }}
          >
            导入文件（PDF / Word / Markdown / 文本）
          </Button>
          <Form.Item name="content" label="面经内容" rules={[{ required: true, message: '请粘贴面经内容' }]}>
            <Input.TextArea rows={12} placeholder="粘贴完整面经，或点上方按钮导入文件" />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={`${detail?.company ?? ''} ${detail?.title ?? ''}`}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={640}
      >
        <p style={{ color: '#999' }}>来源：{detail?.source || '-'}</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{detail?.content}</pre>
      </Drawer>

      <Modal
        title={`AI 分析：${analyzing?.title ?? ''}`}
        open={!!analyzing}
        onCancel={() => setAnalyzing(null)}
        footer={null}
        width={720}
      >
        <Space style={{ marginBottom: 16 }}>
          <Text>参考简历：</Text>
          <Select
            placeholder="选择简历（用于针对性建议）"
            style={{ width: 260 }}
            value={analysisResumeId}
            onChange={setAnalysisResumeId}
            options={resumes.map((r) => ({ value: r.id, label: r.name }))}
          />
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
              <Paragraph strong>📌 考点总结</Paragraph>
              <Paragraph>{analysisResult.summary}</Paragraph>

              <Divider />

              <Paragraph strong>❓ 面试题（{analysisResult.questions.length}）</Paragraph>
              <Collapse
                items={analysisResult.questions.map((q, i) => ({
                  key: String(i),
                  label: (
                    <span>
                      <Tag color="blue">{q.category}</Tag>
                      {q.question}
                    </span>
                  ),
                  children: (
                    <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
                      {q.reference_answer || '（无参考答案）'}
                    </pre>
                  )
                }))}
              />

              <Divider />

              <Paragraph strong>📝 简历优化建议</Paragraph>
              {analysisResult.resume_suggestions.map((s, i) => (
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

export default Interviews
