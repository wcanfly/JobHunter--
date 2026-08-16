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
  Progress,
  Alert,
  Divider,
  Tag,
  Typography,
  Drawer,
  List
} from 'antd'
import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { OfferRatingRecord, OfferRatingResult, SearchResult } from '../types'

const { Text, Paragraph } = Typography

function OfferRating(): JSX.Element {
  const [list, setList] = useState<OfferRatingRecord[]>([])
  const [loading, setLoading] = useState(false)

  // 评分相关
  const [rateOpen, setRateOpen] = useState(false)
  const [rating, setRating] = useState(false)
  const [result, setResult] = useState<{ rating: OfferRatingResult; sources: SearchResult[] } | null>(null)
  const [rateError, setRateError] = useState('')
  const [form] = Form.useForm()

  // 详情
  const [detail, setDetail] = useState<OfferRatingRecord | null>(null)

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      const rows = (await window.api.db.list('offer_ratings')) as OfferRatingRecord[]
      // 按分数降序，取前 20
      setList(rows.sort((a, b) => b.score - a.score).slice(0, 20))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openRate = (): void => {
    form.resetFields()
    setResult(null)
    setRateError('')
    setRateOpen(true)
  }

  const doRate = async (): Promise<void> => {
    const values = await form.validateFields()
    setRating(true)
    setRateError('')
    setResult(null)
    try {
      setResult(await window.api.ai.rateOffer(values))
    } catch (e) {
      setRateError((e as Error).message)
    } finally {
      setRating(false)
    }
  }

  const saveRate = async (): Promise<void> => {
    if (!result) return
    const values = form.getFieldsValue()
    try {
      await window.api.db.insert('offer_ratings', {
        company: values.company ?? '',
        title: values.title ?? '',
        salary: values.salary ?? '',
        jd: values.jd ?? '',
        score: result.rating.score ?? 0,
        dimensions: JSON.stringify(result.rating.dimensions ?? {}),
        reason: result.rating.reason ?? '',
        pros: JSON.stringify(result.rating.pros ?? []),
        cons: JSON.stringify(result.rating.cons ?? []),
        sources: JSON.stringify(result.sources ?? [])
      })
      message.success('评分已保存')
      setRateOpen(false)
      load()
    } catch (e) {
      message.error(`保存失败：${(e as Error).message}`)
    }
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('offer_ratings', id)
    message.success('已删除')
    if (detail?.id === id) setDetail(null)
    load()
  }

  const scoreColor = (s: number): string => (s >= 75 ? '#52c41a' : s >= 60 ? '#faad14' : '#ff4d4f')

  const parseJson = <T,>(s: string, fallback: T): T => {
    try {
      return JSON.parse(s) as T
    } catch {
      return fallback
    }
  }

  const columns: ColumnsType<OfferRatingRecord> = [
    { title: '排名', width: 60, render: (_: unknown, __: unknown, i: number) => <b>#{i + 1}</b> },
    { title: '公司', dataIndex: 'company', width: 140 },
    { title: '岗位', dataIndex: 'title', render: (t: string) => t || '-' },
    { title: '薪资', dataIndex: 'salary', width: 120, render: (s: string) => s || '-' },
    {
      title: '评分',
      dataIndex: 'score',
      width: 140,
      sorter: (a, b) => a.score - b.score,
      render: (s: number, r: OfferRatingRecord) => (
        <a
          onClick={() => setDetail(r)}
          title="查看评价"
          style={{ color: scoreColor(s), fontWeight: 700, fontSize: 16 }}
        >
          {s}
        </a>
      )
    },
    { title: '时间', dataIndex: 'created_at', width: 180 },
    {
      title: '操作',
      width: 140,
      render: (_: unknown, r: OfferRatingRecord) => (
        <Space>
          <a onClick={() => setDetail(r)}>详情</a>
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
        <span style={{ fontSize: 16, fontWeight: 600 }}>Offer 评分（前 20）</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openRate}>
          评一个 Offer
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} pagination={false} />

      {/* 评分 Modal */}
      <Modal
        title="Offer 评分"
        open={rateOpen}
        onCancel={() => setRateOpen(false)}
        footer={null}
        width={680}
      >
        <Form form={form} layout="vertical">
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="company" label="公司" rules={[{ required: true, message: '请输入公司名' }]}>
              <Input placeholder="如：字节跳动" style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="title" label="岗位">
              <Input placeholder="如：AI 应用开发" style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="salary" label="薪资">
              <Input placeholder="如：25k*15" style={{ width: 160 }} />
            </Form.Item>
          </Space>
          <Form.Item name="jd" label="岗位 JD（可选）">
            <Input.TextArea rows={3} placeholder="粘贴岗位 JD，评估更准" />
          </Form.Item>
        </Form>

        {!result && (
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            loading={rating}
            onClick={doRate}
          >
            联网搜索 + AI 评分
          </Button>
        )}

        {rateError && <Alert type="error" message={rateError} showIcon style={{ marginTop: 12 }} />}

        {result && (
          <div style={{ marginTop: 16 }}>
            <Divider />
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 48, fontWeight: 700, color: scoreColor(result.rating.score) }}>
                {result.rating.score}
              </div>
              <Text type="secondary">综合评分</Text>
            </div>

            <Space direction="vertical" style={{ width: '100%' }} size={4}>
              {Object.entries(result.rating.dimensions).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Text style={{ width: 90 }}>{k}</Text>
                  <Progress percent={v} style={{ flex: 1, margin: 0 }} />
                </div>
              ))}
            </Space>

            <Paragraph strong style={{ marginTop: 16 }}>📝 评估理由</Paragraph>
            <Paragraph>{result.rating.reason}</Paragraph>

            <Paragraph strong>👍 优点</Paragraph>
            <List
              size="small"
              dataSource={result.rating.pros}
              renderItem={(p) => <List.Item>· {p}</List.Item>}
            />

            <Paragraph strong>👎 缺点 / 风险</Paragraph>
            <List
              size="small"
              dataSource={result.rating.cons}
              renderItem={(c) => <List.Item>· {c}</List.Item>}
            />

            {result.sources.length > 0 && (
              <>
                <Paragraph strong style={{ marginTop: 8 }}>🔗 信息来源</Paragraph>
                <List
                  size="small"
                  dataSource={result.sources}
                  renderItem={(s) => (
                    <List.Item>
                      <a href={s.url} target="_blank" rel="noreferrer">
                        {s.title}
                      </a>
                    </List.Item>
                  )}
                />
              </>
            )}

            <Button type="primary" onClick={saveRate} style={{ marginTop: 16 }}>
              保存到评分记录
            </Button>
          </div>
        )}
      </Modal>

      {/* 详情 Drawer */}
      <Drawer title={`${detail?.company ?? ''} ${detail?.title ?? ''}`} open={!!detail} onClose={() => setDetail(null)} width={520}>
        {detail && (
          <div>
            <Space>
              <Tag color="blue">{detail.salary || '薪资未填'}</Tag>
              <b style={{ fontSize: 20, color: scoreColor(detail.score) }}>{detail.score} 分</b>
            </Space>

            <Divider />
            <Paragraph strong>各维度</Paragraph>
            <Space direction="vertical" style={{ width: '100%' }} size={4}>
              {Object.entries(parseJson<Record<string, number>>(detail.dimensions, {})).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Text style={{ width: 90 }}>{k}</Text>
                  <Progress percent={v} style={{ flex: 1, margin: 0 }} />
                </div>
              ))}
            </Space>

            <Divider />
            <Paragraph strong>评估理由</Paragraph>
            <Paragraph>{detail.reason}</Paragraph>

            <Paragraph strong>优点</Paragraph>
            {parseJson<string[]>(detail.pros, []).map((p, i) => (
              <Paragraph key={i} style={{ marginBottom: 4 }}>· {p}</Paragraph>
            ))}

            <Paragraph strong style={{ marginTop: 8 }}>缺点 / 风险</Paragraph>
            {parseJson<string[]>(detail.cons, []).map((c, i) => (
              <Paragraph key={i} style={{ marginBottom: 4 }}>· {c}</Paragraph>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  )
}

export default OfferRating
