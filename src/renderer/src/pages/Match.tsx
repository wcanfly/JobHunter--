import { useEffect, useState } from 'react'
import {
  Table,
  Button,
  Modal,
  Input,
  Select,
  Space,
  Popconfirm,
  message,
  Progress,
  Tag,
  List,
  Typography,
  Alert,
  Drawer,
  Divider,
  Empty
} from 'antd'
import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { Resume, MatchResult, MatchReport } from '../types'

const { Text, Paragraph } = Typography

function Match(): JSX.Element {
  const [list, setList] = useState<MatchReport[]>([])
  const [loading, setLoading] = useState(false)

  // 新建匹配
  const [resumes, setResumes] = useState<Resume[]>([])
  const [matchOpen, setMatchOpen] = useState(false)
  const [matching, setMatching] = useState(false)
  const [matchError, setMatchError] = useState('')
  const [resumeId, setResumeId] = useState<number>()
  const [jdText, setJdText] = useState('')

  // 详情
  const [detail, setDetail] = useState<MatchReport | null>(null)
  const [detailTitle, setDetailTitle] = useState('')

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('match_reports')) as MatchReport[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openMatch = async (): Promise<void> => {
    setResumes((await window.api.db.list('resumes')) as Resume[])
    setResumeId(undefined)
    setJdText('')
    setMatchError('')
    setMatchOpen(true)
  }

  const doMatch = async (): Promise<void> => {
    if (!jdText.trim()) {
      message.warning('请先粘贴 JD')
      return
    }
    const resume = resumes.find((r) => r.id === resumeId)
    if (!resume?.content) {
      message.warning('请选择一份有内容的简历')
      return
    }
    setMatching(true)
    setMatchError('')
    try {
      const result = await window.api.ai.match(jdText, resume.content)
      const id = await window.api.db.insert('match_reports', {
        title: result.title,
        jd_content: jdText,
        resume_name: resume.name,
        score: result.score,
        result_detail: JSON.stringify(result)
      })
      message.success('匹配完成，已保存')
      setMatchOpen(false)
      await load()
      // 自动打开刚保存的记录详情
      const saved = (await window.api.db.get('match_reports', id)) as MatchReport
      setDetail(saved)
      setDetailTitle(saved.title)
    } catch (e) {
      setMatchError((e as Error).message)
    } finally {
      setMatching(false)
    }
  }

  const parseResult = (r: MatchReport): MatchResult | null => {
    try {
      return JSON.parse(r.result_detail) as MatchResult
    } catch {
      return null
    }
  }

  const viewDetail = (r: MatchReport): void => {
    setDetail(r)
    setDetailTitle(r.title)
  }

  const saveTitle = async (): Promise<void> => {
    if (!detail) return
    const title = detailTitle.trim()
    if (!title) {
      message.warning('标题不能为空')
      return
    }
    await window.api.db.update('match_reports', detail.id, { title })
    message.success('标题已更新')
    setDetail({ ...detail, title })
    load()
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('match_reports', id)
    message.success('已删除')
    if (detail?.id === id) setDetail(null)
    load()
  }

  const scoreColor = (s: number): string => (s >= 70 ? '#52c41a' : s >= 50 ? '#faad14' : '#ff4d4f')

  const columns: ColumnsType<MatchReport> = [
    {
      title: '标题',
      dataIndex: 'title',
      render: (t: string, r: MatchReport) => <a onClick={() => viewDetail(r)}>{t || '（未命名）'}</a>
    },
    {
      title: '评分',
      dataIndex: 'score',
      width: 90,
      render: (s: number, r: MatchReport) => (
        <a onClick={() => viewDetail(r)} style={{ fontWeight: 700, color: scoreColor(s) }}>
          {s}
        </a>
      )
    },
    { title: '简历', dataIndex: 'resume_name', width: 160, render: (n: string) => n || '-' },
    { title: '时间', dataIndex: 'created_at', width: 170 },
    {
      title: '操作',
      width: 140,
      render: (_: unknown, r: MatchReport) => (
        <Space>
          <a onClick={() => viewDetail(r)}>详情</a>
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
        <span style={{ fontSize: 16, fontWeight: 600 }}>JD 匹配记录</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={openMatch}>
          新建匹配
        </Button>
      </div>

      <Table rowKey="id" loading={loading} dataSource={list} columns={columns} />

      {/* 新建匹配 Modal */}
      <Modal
        title="新建 JD 匹配"
        open={matchOpen}
        onCancel={() => setMatchOpen(false)}
        footer={null}
        width={640}
      >
        <Space direction="vertical" style={{ width: '100%' }} size={16}>
          <Space>
            <Text>选择简历：</Text>
            <Select
              placeholder="选择一份简历"
              style={{ width: 280 }}
              value={resumeId}
              onChange={setResumeId}
              options={resumes.map((r) => ({ value: r.id, label: r.name }))}
            />
          </Space>
          <Input.TextArea
            rows={8}
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="粘贴岗位 JD（职位描述）..."
          />
          {matchError && <Alert type="error" message={matchError} showIcon />}
          <Button type="primary" icon={<ThunderboltOutlined />} loading={matching} onClick={doMatch}>
            一键匹配并保存
          </Button>
        </Space>
      </Modal>

      {/* 详情 Drawer */}
      <Drawer
        title={null}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={640}
        styles={{ body: { paddingTop: 8 } }}
      >
        {detail &&
          (() => {
            const result = parseResult(detail)
            return (
              <div>
                {/* 标题编辑 */}
                <Space.Compact style={{ width: '100%', marginBottom: 8 }}>
                  <Input value={detailTitle} onChange={(e) => setDetailTitle(e.target.value)} />
                  <Button type="primary" onClick={saveTitle}>
                    重命名
                  </Button>
                </Space.Compact>

                {!result ? (
                  <Empty description="该记录暂无详情" style={{ marginTop: 40 }} />
                ) : (
                  <div>
                    <div style={{ textAlign: 'center', marginBottom: 16 }}>
                      <div style={{ fontSize: 52, fontWeight: 700, color: scoreColor(result.score) }}>
                        {result.score}
                      </div>
                      <Text type="secondary">匹配度评分</Text>
                    </div>

                    <Paragraph>{result.summary}</Paragraph>

                    <Space direction="vertical" style={{ width: '100%' }} size={4}>
                      {Object.entries(result.radar).map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <Text style={{ width: 90 }}>{k}</Text>
                          <Progress percent={v} style={{ flex: 1, margin: 0 }} />
                        </div>
                      ))}
                    </Space>

                    <div style={{ marginTop: 20 }}>
                      <Text strong>✅ 已匹配技能</Text>
                      <div style={{ marginTop: 8 }}>
                        {result.matched_skills.map((s) => (
                          <Tag color="green" key={s}>
                            {s}
                          </Tag>
                        ))}
                      </div>
                    </div>

                    <div style={{ marginTop: 16 }}>
                      <Text strong>⚠️ 缺失技能</Text>
                      <div style={{ marginTop: 8 }}>
                        {result.missing_skills.map((s) => (
                          <Tag color="red" key={s}>
                            {s}
                          </Tag>
                        ))}
                      </div>
                    </div>

                    <Divider />
                    <Paragraph strong>💡 改进建议</Paragraph>
                    <List
                      size="small"
                      dataSource={result.suggestions}
                      renderItem={(s, i) => (
                        <List.Item>
                          <Text>
                            {i + 1}. {s}
                          </Text>
                        </List.Item>
                      )}
                    />

                    <Divider />
                    <Paragraph type="secondary">JD 原文</Paragraph>
                    <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: '#666' }}>
                      {detail.jd_content}
                    </pre>
                  </div>
                )}
              </div>
            )
          })()}
      </Drawer>
    </div>
  )
}

export default Match
