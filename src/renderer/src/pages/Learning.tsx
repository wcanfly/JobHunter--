import { useEffect, useState } from 'react'
import {
  Table,
  Button,
  Modal,
  Input,
  Space,
  Popconfirm,
  message,
  Progress,
  Checkbox,
  Alert,
  Divider,
  Tag,
  Typography,
  Drawer,
  Empty
} from 'antd'
import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { LearningPlanRecord, LearningPlan, PlanItem } from '../types'

const { Text, Paragraph } = Typography

function Learning(): JSX.Element {
  const [list, setList] = useState<LearningPlanRecord[]>([])
  const [loading, setLoading] = useState(false)

  // 新建相关
  const [newOpen, setNewOpen] = useState(false)
  const [gapText, setGapText] = useState('')
  const [generating, setGenerating] = useState(false)
  const [preview, setPreview] = useState<LearningPlan | null>(null)
  const [previewTitle, setPreviewTitle] = useState('')
  const [genError, setGenError] = useState('')

  // 详情相关
  const [detail, setDetail] = useState<LearningPlanRecord | null>(null)

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('learning_plans')) as LearningPlanRecord[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const parseItems = (r: LearningPlanRecord): PlanItem[] => {
    try {
      return JSON.parse(r.items) as PlanItem[]
    } catch {
      return []
    }
  }

  const openNew = (): void => {
    setGapText('')
    setPreview(null)
    setPreviewTitle('')
    setGenError('')
    setNewOpen(true)
  }

  const generate = async (): Promise<void> => {
    if (!gapText.trim()) {
      message.warning('请先输入技能差距')
      return
    }
    setGenerating(true)
    setGenError('')
    try {
      const plan = await window.api.ai.generatePlan(gapText)
      setPreview(plan)
      setPreviewTitle(plan.title)
    } catch (e) {
      setGenError((e as Error).message)
    } finally {
      setGenerating(false)
    }
  }

  const savePlan = async (): Promise<void> => {
    if (!preview) return
    const items = preview.items.map((i) => ({ ...i, done: false }))
    await window.api.db.insert('learning_plans', {
      title: previewTitle || preview.title,
      items: JSON.stringify(items),
      status: '进行中'
    })
    message.success('学习计划已保存')
    setNewOpen(false)
    load()
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('learning_plans', id)
    message.success('已删除')
    if (detail?.id === id) setDetail(null)
    load()
  }

  const toggleItem = async (plan: LearningPlanRecord, index: number): Promise<void> => {
    const items = parseItems(plan)
    items[index].done = !items[index].done
    await window.api.db.update('learning_plans', plan.id, { items: JSON.stringify(items) })
    setDetail({ ...plan, items: JSON.stringify(items) })
    load()
  }

  const columns: ColumnsType<LearningPlanRecord> = [
    { title: '标题', dataIndex: 'title' },
    {
      title: '进度',
      width: 200,
      render: (_: unknown, r: LearningPlanRecord) => {
        const items = parseItems(r)
        const done = items.filter((i) => i.done).length
        const percent = items.length ? Math.round((done / items.length) * 100) : 0
        return <Progress percent={percent} size="small" />
      }
    },
    { title: '状态', dataIndex: 'status', width: 100, render: (s: string) => <Tag color="blue">{s}</Tag> },
    { title: '创建时间', dataIndex: 'created_at', width: 180 },
    {
      title: '操作',
      width: 160,
      render: (_: unknown, r: LearningPlanRecord) => (
        <Space>
          <a onClick={() => setDetail(r)}>查看</a>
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
        <span style={{ fontSize: 16, fontWeight: 600 }}>学习规划</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
          新建学习计划
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} />

      {/* 新建计划 Modal */}
      <Modal
        title="新建学习计划"
        open={newOpen}
        onOk={savePlan}
        onCancel={() => setNewOpen(false)}
        okText="保存计划"
        okButtonProps={{ disabled: !preview }}
        width={680}
      >
        <Paragraph type="secondary">
          输入你的技能差距（可粘贴 JD 匹配出的「缺失技能」），AI 自动生成学习计划。
        </Paragraph>
        <Input.TextArea
          rows={4}
          value={gapText}
          onChange={(e) => setGapText(e.target.value)}
          placeholder="如：不会 RAG 的工程落地、没做过 Agent、对 Transformer 细节不熟、缺少微调经验..."
        />
        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          loading={generating}
          onClick={generate}
          style={{ marginTop: 12 }}
        >
          AI 生成计划
        </Button>

        {genError && <Alert type="error" message={genError} showIcon style={{ marginTop: 12 }} />}

        {preview && (
          <div style={{ marginTop: 16 }}>
            <Divider />
            <Text strong>计划标题：</Text>
            <Input
              value={previewTitle}
              onChange={(e) => setPreviewTitle(e.target.value)}
              style={{ marginTop: 8 }}
            />
            <div style={{ marginTop: 16, maxHeight: 260, overflow: 'auto' }}>
              {preview.items.map((item, i) => (
                <div
                  key={i}
                  style={{
                    padding: '8px 12px',
                    background: '#fafafa',
                    borderRadius: 6,
                    marginBottom: 8
                  }}
                >
                  <Text strong>
                    {i + 1}. {item.topic}
                  </Text>
                  <div style={{ color: '#666', fontSize: 13, marginTop: 4 }}>{item.detail}</div>
                  {item.resources && (
                    <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>📚 {item.resources}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* 详情 Drawer */}
      <Drawer
        title={detail?.title ?? ''}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={560}
      >
        {detail &&
          (parseItems(detail).length === 0 ? (
            <Empty description="该计划暂无条目" />
          ) : (
            parseItems(detail).map((item, i) => (
              <div
                key={i}
                style={{
                  padding: '12px',
                  border: '1px solid #f0f0f0',
                  borderRadius: 8,
                  marginBottom: 12
                }}
              >
                <Checkbox
                  checked={!!item.done}
                  onChange={() => toggleItem(detail, i)}
                  style={{ fontWeight: 600 }}
                >
                  {item.topic}
                </Checkbox>
                <div style={{ color: '#666', fontSize: 13, marginTop: 6, marginLeft: 24 }}>
                  {item.detail}
                </div>
                {item.resources && (
                  <div style={{ color: '#999', fontSize: 12, marginTop: 4, marginLeft: 24 }}>
                    📚 {item.resources}
                  </div>
                )}
              </div>
            ))
          ))}
      </Drawer>
    </div>
  )
}

export default Learning
