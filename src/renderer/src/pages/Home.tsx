import { useEffect, useState } from 'react'
import {
  Card,
  Row,
  Col,
  Statistic,
  Typography,
  Progress,
  Tag,
  Space,
  Input,
  Button,
  Select,
  DatePicker,
  Checkbox,
  message,
  Popconfirm
} from 'antd'
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import dayjs, { Dayjs } from 'dayjs'
import { Application, APPLICATION_STATUS, Reminder } from '../types'

const { Title, Text } = Typography

const STATUS_COLOR: Record<string, string> = {
  待投递: 'default',
  已投递: 'blue',
  测评: 'gold',
  AI面: 'lime',
  笔试: 'cyan',
  一面: 'geekblue',
  二面: 'purple',
  三面: 'magenta',
  HR面: 'orange',
  Offer: 'green',
  终止流程: 'red'
}

// 截止提醒的「环节」选项（投递流程中推进环节）
const STAGES = ['测评', 'AI面', '笔试', '一面', '二面', '三面', 'HR面', 'Offer']

// 剩余时间标签（今天/明天/后天 对应 24h/48h/72h 三档紧急度）
function formatRemain(deadline: string): { text: string; color: string } {
  const today = dayjs().startOf('day')
  const d = dayjs(deadline).startOf('day')
  const diffDay = d.diff(today, 'day') // 0=今天 1=明天 负数=已过期
  if (diffDay < 0) return { text: '已过期', color: 'red' }
  if (diffDay === 0) return { text: '今天截止', color: 'red' }
  if (diffDay === 1) return { text: '明天截止', color: 'orange' }
  if (diffDay === 2) return { text: '后天截止', color: 'gold' }
  return { text: `剩 ${diffDay} 天`, color: 'blue' }
}

function Home(): JSX.Element {
  const [apps, setApps] = useState<Application[]>([])
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [companyText, setCompanyText] = useState('')
  const [stage, setStage] = useState<string>('')
  const [deadlineDay, setDeadlineDay] = useState<Dayjs | null>(null)

  const loadReminders = async (): Promise<void> => {
    setReminders((await window.api.db.list('reminders')) as Reminder[])
  }

  useEffect(() => {
    window.api.db.list('applications').then((rows) => setApps(rows as Application[]))
    loadReminders()
  }, [])

  const addReminder = async (): Promise<void> => {
    if (!companyText.trim()) {
      message.warning('请填写公司')
      return
    }
    if (!stage) {
      message.warning('请选择环节')
      return
    }
    if (!deadlineDay) {
      message.warning('请选择截止日期')
      return
    }
    await window.api.db.insert('reminders', {
      company: companyText.trim(),
      stage,
      deadline: deadlineDay.format('YYYY-MM-DD')
    })
    setCompanyText('')
    setStage('')
    setDeadlineDay(null)
    loadReminders()
  }

  const toggleDone = async (r: Reminder): Promise<void> => {
    await window.api.db.update('reminders', r.id, { done: r.done ? 0 : 1 })
    loadReminders()
  }

  const removeReminder = async (id: number): Promise<void> => {
    await window.api.db.remove('reminders', id)
    loadReminders()
  }

  // 未完成在前（按截止日期升序 = 越临近越靠前），已完成沉底
  const sortedReminders = [...reminders].sort((a, b) => {
    if (a.done !== b.done) return a.done - b.done
    return a.deadline.localeCompare(b.deadline)
  })

  const total = apps.length
  const offer = apps.filter((a) => a.status === 'Offer').length
  const rejected = apps.filter((a) => a.status === '终止流程').length
  const inProgress = apps.filter((a) =>
    ['测评', 'AI面', '笔试', '一面', '二面', '三面', 'HR面'].includes(a.status)
  ).length
  // 进面率 = 进入测评/笔试及之后阶段 / 总投递
  const interviewRate = total ? Math.round(((inProgress + offer) / total) * 100) : 0

  const countByStatus = (status: string): number => apps.filter((a) => a.status === status).length

  return (
    <div>
      <Title level={3}>秋招投递看板</Title>

      <Card title="截止提醒" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Input
            placeholder="公司，如：字节跳动"
            value={companyText}
            onChange={(e) => setCompanyText(e.target.value)}
            onPressEnter={addReminder}
            style={{ flex: 1 }}
          />
          <Select
            placeholder="环节"
            value={stage || undefined}
            onChange={(v) => setStage(v)}
            options={STAGES.map((s) => ({ value: s, label: s }))}
            style={{ width: 120 }}
          />
          <DatePicker
            value={deadlineDay}
            onChange={(d) => setDeadlineDay(d)}
            placeholder="截止日期"
            style={{ width: 150 }}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={addReminder}>
            添加
          </Button>
        </div>

        <div style={{ marginTop: 8 }}>
          {sortedReminders.length === 0 ? (
            <Text type="secondary">暂无截止提醒</Text>
          ) : (
            sortedReminders.map((r) => {
              const done = !!r.done
              const remain = formatRemain(r.deadline)
              return (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '8px 0',
                    borderBottom: '1px solid #f0f0f0',
                    opacity: done ? 0.4 : 1
                  }}
                >
                  <Checkbox checked={done} onChange={() => toggleDone(r)} />
                  <span
                    style={{
                      color: done ? '#999' : '#333',
                      fontWeight: 600,
                      textDecoration: done ? 'line-through' : 'none'
                    }}
                  >
                    {r.company}
                  </span>
                  <Tag color={STATUS_COLOR[r.stage]}>{r.stage}</Tag>
                  <span style={{ color: '#666' }}>{r.deadline}</span>
                  <Tag color={remain.color}>{remain.text}</Tag>
                  <Popconfirm title="确认删除这条提醒？" onConfirm={() => removeReminder(r.id)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </div>
              )
            })
          )}
        </div>
      </Card>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总投递" value={total} suffix="家" />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="推进中（测评/面试）" value={inProgress} suffix="家" />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="Offer" value={offer} suffix="个" valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="终止流程" value={rejected} suffix="家" valueStyle={{ color: '#ff4d4f' }} />
          </Card>
        </Col>
      </Row>

      <Card title="进面率" style={{ marginBottom: 16 }}>
        <Progress
          percent={interviewRate}
          status={interviewRate >= 50 ? 'success' : interviewRate >= 25 ? 'active' : 'normal'}
        />
        <Text type="secondary">
          {total
            ? `已投 ${total} 家，其中 ${inProgress + offer} 家进入测评/笔试/面试阶段`
            : '还没有投递记录，去「投递看板」添加吧'}
        </Text>
      </Card>

      <Card title="状态分布">
        <Space size={[12, 12]} wrap>
          {APPLICATION_STATUS.map((status) => {
            const n = countByStatus(status)
            return (
              <Tag key={status} color={STATUS_COLOR[status]} style={{ fontSize: 14, padding: '4px 12px' }}>
                {status}：{n}
              </Tag>
            )
          })}
        </Space>
      </Card>
    </div>
  )
}

export default Home
