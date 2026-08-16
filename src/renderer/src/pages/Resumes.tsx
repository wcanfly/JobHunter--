import { useEffect, useState } from 'react'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Space,
  Popconfirm,
  message,
  Tag,
  Alert,
  Spin,
  Divider,
  List,
  Typography,
  Progress
} from 'antd'
import { PlusOutlined, ThunderboltOutlined, UploadOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { Resume, DIRECTIONS, OptimizeResult, ResumeRatingResult } from '../types'

const { Text, Paragraph } = Typography

function Resumes(): JSX.Element {
  const [list, setList] = useState<Resume[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Resume | null>(null)
  const [form] = Form.useForm()
  const [importing, setImporting] = useState(false)

  // AI 优化相关
  const [optimizing, setOptimizing] = useState<Resume | null>(null)
  const [optimizeJd, setOptimizeJd] = useState('')
  const [optimizeLoading, setOptimizeLoading] = useState(false)
  const [optimizeResult, setOptimizeResult] = useState<OptimizeResult | null>(null)
  const [optimizeError, setOptimizeError] = useState('')

  // 简历打分相关
  const [ratingResume, setRatingResume] = useState<Resume | null>(null)
  const [ratingLoading, setRatingLoading] = useState(false)
  const [ratingDetail, setRatingDetail] = useState<ResumeRatingResult | null>(null)
  const [ratingError, setRatingError] = useState('')

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('resumes')) as Resume[])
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

  const openEdit = (r: Resume): void => {
    setEditing(r)
    form.setFieldsValue(r)
    setModalOpen(true)
  }

  const importFile = async (): Promise<void> => {
    setImporting(true)
    try {
      const result = await window.api.file.import()
      if (result) {
        form.setFieldValue('content', result.content)
        if (!form.getFieldValue('name')) {
          form.setFieldValue('name', result.name.replace(/\.[^.]+$/, ''))
        }
        message.success('已导入文件内容')
      }
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setImporting(false)
    }
  }

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields()
    if (editing) {
      await window.api.db.update('resumes', editing.id, values)
      message.success('已更新')
    } else {
      await window.api.db.insert('resumes', values)
      message.success('已创建')
    }
    setModalOpen(false)
    load()
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('resumes', id)
    message.success('已删除')
    load()
  }

  const openOptimize = (r: Resume): void => {
    setOptimizing(r)
    setOptimizeJd('')
    setOptimizeResult(null)
    setOptimizeError('')
  }

  const runOptimize = async (): Promise<void> => {
    if (!optimizing) return
    setOptimizeLoading(true)
    setOptimizeError('')
    setOptimizeResult(null)
    try {
      setOptimizeResult(await window.api.ai.optimizeResume(optimizing.content, optimizeJd))
    } catch (e) {
      setOptimizeError((e as Error).message)
    } finally {
      setOptimizeLoading(false)
    }
  }

  const applyOptimize = async (): Promise<void> => {
    if (!optimizing || !optimizeResult) return
    await window.api.db.update('resumes', optimizing.id, { content: optimizeResult.optimized_content })
    message.success('优化结果已应用到简历')
    setOptimizing(null)
    load()
  }

  // 打分：调用 API 并保存结果到简历（之后点分数直接看，不再调 API）
  const openRate = (r: Resume): void => {
    setRatingResume(r)
    setRatingDetail(null)
    setRatingError('')
    setRatingLoading(true)
    window.api.ai
      .rateResume(r.content)
      .then(async (result) => {
        await window.api.db.update('resumes', r.id, {
          score: result.score,
          rating_detail: JSON.stringify(result)
        })
        setRatingDetail(result)
        load()
      })
      .catch((e) => setRatingError((e as Error).message))
      .finally(() => setRatingLoading(false))
  }

  // 查看已保存的评分（从数据库读，不调 API）
  const viewRating = (r: Resume): void => {
    setRatingResume(r)
    setRatingError('')
    try {
      setRatingDetail(JSON.parse(r.rating_detail) as ResumeRatingResult)
    } catch {
      setRatingDetail(null)
    }
  }

  const scoreColor = (s: number): string => (s >= 75 ? '#52c41a' : s >= 55 ? '#faad14' : '#ff4d4f')

  const columns: ColumnsType<Resume> = [
    { title: '名称', dataIndex: 'name' },
    {
      title: '方向',
      dataIndex: 'direction',
      render: (d: string) => (d ? <Tag color="blue">{d}</Tag> : '-')
    },
    {
      title: '评分',
      dataIndex: 'score',
      width: 90,
      render: (score: number, r: Resume) =>
        score > 0 ? (
          <a onClick={() => viewRating(r)} style={{ fontWeight: 700, color: scoreColor(score) }}>
            {score}
          </a>
        ) : (
          <Text type="secondary">未评分</Text>
        )
    },
    { title: '更新时间', dataIndex: 'updated_at', width: 160 },
    {
      title: '操作',
      width: 260,
      render: (_: unknown, r: Resume) => (
        <Space size={4}>
          <a onClick={() => openEdit(r)}>编辑</a>
          <a onClick={() => openRate(r)}>打分</a>
          <a onClick={() => openOptimize(r)}>优化</a>
          <Popconfirm title="确认删除该简历？" onConfirm={() => onRemove(r.id)}>
            <a style={{ color: '#ff4d4f' }}>删除</a>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>简历管理</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新增简历
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} />

      <Modal
        title={editing ? '编辑简历' : '新增简历'}
        open={modalOpen}
        onOk={onSave}
        onCancel={() => setModalOpen(false)}
        width={640}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入简历名称' }]}>
            <Input placeholder="如：AI全栈-主简历" />
          </Form.Item>
          <Form.Item name="direction" label="求职方向">
            <Select options={DIRECTIONS.map((d) => ({ value: d, label: d }))} placeholder="选择方向" />
          </Form.Item>
          <Button
            icon={<UploadOutlined />}
            loading={importing}
            onClick={importFile}
            style={{ marginBottom: 8 }}
          >
            导入文件（PDF / Word / Markdown / 文本）
          </Button>
          <Form.Item name="content" label="简历内容">
            <Input.TextArea rows={10} placeholder="粘贴简历文本，或点上方按钮导入文件" />
          </Form.Item>
        </Form>
      </Modal>

      {/* AI 优化 Modal */}
      <Modal
        title={`AI 优化：${optimizing?.name ?? ''}`}
        open={!!optimizing}
        onCancel={() => setOptimizing(null)}
        footer={null}
        width={760}
      >
        <Paragraph type="secondary">可选：粘贴目标 JD，让优化更有针对性。</Paragraph>
        <Input.TextArea
          rows={3}
          value={optimizeJd}
          onChange={(e) => setOptimizeJd(e.target.value)}
          placeholder="目标 JD（可选）..."
          style={{ marginBottom: 12 }}
        />
        <Button type="primary" icon={<ThunderboltOutlined />} loading={optimizeLoading} onClick={runOptimize}>
          开始优化
        </Button>

        {optimizeError && <Alert type="error" message={optimizeError} showIcon style={{ marginTop: 16 }} />}

        <Spin spinning={optimizeLoading}>
          {optimizeResult && (
            <div style={{ marginTop: 16 }}>
              <Divider />
              <Paragraph strong>✨ 优化后的简历</Paragraph>
              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'inherit',
                  background: '#fafafa',
                  padding: 16,
                  borderRadius: 8,
                  maxHeight: 300,
                  overflow: 'auto'
                }}
              >
                {optimizeResult.optimized_content}
              </pre>

              <Paragraph strong style={{ marginTop: 16 }}>
                📌 优化点
              </Paragraph>
              <List
                size="small"
                dataSource={optimizeResult.changes}
                renderItem={(c, i) => (
                  <List.Item>
                    <Text>
                      {i + 1}. {c}
                    </Text>
                  </List.Item>
                )}
              />

              <Button type="primary" onClick={applyOptimize} style={{ marginTop: 16 }}>
                应用到简历
              </Button>
            </div>
          )}
        </Spin>
      </Modal>

      {/* 简历打分 Modal */}
      <Modal
        title={`简历打分：${ratingResume?.name ?? ''}`}
        open={!!ratingResume}
        onCancel={() => setRatingResume(null)}
        footer={null}
        width={680}
      >
        {ratingError && <Alert type="error" message={ratingError} showIcon style={{ marginBottom: 16 }} />}

        <Spin spinning={ratingLoading}>
          {ratingDetail && (
            <div>
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div
                  style={{
                    fontSize: 52,
                    fontWeight: 700,
                    color:
                      ratingDetail.score >= 75 ? '#52c41a' : ratingDetail.score >= 55 ? '#faad14' : '#ff4d4f'
                  }}
                >
                  {ratingDetail.score}
                </div>
                <Text type="secondary">简历综合评分</Text>
              </div>

              <Paragraph>{ratingDetail.summary}</Paragraph>

              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                {Object.entries(ratingDetail.dimensions).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Text style={{ width: 90 }}>{k}</Text>
                    <Progress percent={v} style={{ flex: 1, margin: 0 }} />
                  </div>
                ))}
              </Space>

              <Paragraph strong style={{ marginTop: 16 }}>
                👍 优点
              </Paragraph>
              <List
                size="small"
                dataSource={ratingDetail.strengths}
                renderItem={(s) => <List.Item>· {s}</List.Item>}
              />

              <Paragraph strong>👎 问题</Paragraph>
              <List
                size="small"
                dataSource={ratingDetail.weaknesses}
                renderItem={(w) => <List.Item>· {w}</List.Item>}
              />

              <Paragraph strong>💡 改进建议</Paragraph>
              <List
                size="small"
                dataSource={ratingDetail.suggestions}
                renderItem={(s, i) => (
                  <List.Item>
                    <Text>
                      {i + 1}. {s}
                    </Text>
                  </List.Item>
                )}
              />
            </div>
          )}
        </Spin>
      </Modal>
    </div>
  )
}

export default Resumes
