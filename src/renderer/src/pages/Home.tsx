import { useEffect, useState } from 'react'
import { Card, Row, Col, Statistic, Typography, Progress, Tag, Space } from 'antd'
import { Application, APPLICATION_STATUS } from '../types'

const { Title, Text } = Typography

const STATUS_COLOR: Record<string, string> = {
  待投递: 'default',
  已投递: 'blue',
  笔试: 'cyan',
  一面: 'geekblue',
  二面: 'purple',
  三面: 'magenta',
  HR面: 'orange',
  Offer: 'green',
  终止流程: 'red'
}

function Home(): JSX.Element {
  const [apps, setApps] = useState<Application[]>([])

  useEffect(() => {
    window.api.db.list('applications').then((rows) => setApps(rows as Application[]))
  }, [])

  const total = apps.length
  const offer = apps.filter((a) => a.status === 'Offer').length
  const rejected = apps.filter((a) => a.status === '终止流程').length
  const inProgress = apps.filter((a) => ['笔试', '一面', '二面', '三面', 'HR面'].includes(a.status)).length
  // 进面率 = 进入笔试及之后阶段 / 总投递
  const interviewRate = total ? Math.round(((inProgress + offer) / total) * 100) : 0

  const countByStatus = (status: string): number => apps.filter((a) => a.status === status).length

  return (
    <div>
      <Title level={3}>秋招投递看板</Title>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总投递" value={total} suffix="家" />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="推进中（笔试/面试）" value={inProgress} suffix="家" />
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
            ? `已投 ${total} 家，其中 ${inProgress + offer} 家进入笔试/面试阶段`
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
