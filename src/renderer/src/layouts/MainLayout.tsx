import { useState } from 'react'
import { Layout, Menu, Button, FloatButton, Drawer } from 'antd'
import {
  HomeOutlined,
  FileTextOutlined,
  ProjectOutlined,
  AimOutlined,
  BookOutlined,
  AudioOutlined,
  ReadOutlined,
  SettingOutlined,
  MessageOutlined,
  StarOutlined,
  RobotOutlined
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import SettingsModal from '../components/SettingsModal'
import ChatPanel from '../components/ChatPanel'

const { Sider, Content } = Layout

const menuItems = [
  { key: '/', icon: <HomeOutlined />, label: '首页概览' },
  { key: '/resumes', icon: <FileTextOutlined />, label: '简历' },
  { key: '/applications', icon: <ProjectOutlined />, label: '投递看板' },
  { key: '/match', icon: <AimOutlined />, label: 'JD匹配' },
  { key: '/interviews', icon: <BookOutlined />, label: '面经库' },
  { key: '/records', icon: <AudioOutlined />, label: '面试记录' },
  { key: '/mock-interview', icon: <RobotOutlined />, label: 'AI模拟面试' },
  { key: '/learning', icon: <ReadOutlined />, label: '学习规划' },
  { key: '/offer', icon: <StarOutlined />, label: 'Offer评分' }
]

function MainLayout(): JSX.Element {
  const navigate = useNavigate()
  const location = useLocation()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="light" width={200}>
        <div
          style={{
            height: 48,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 600,
            fontSize: 15,
            borderBottom: '1px solid #f0f0f0'
          }}
        >
          秋招求职助手
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0, height: 'calc(100vh - 96px)', overflowY: 'auto' }}
        />
        <div style={{ padding: 8, borderTop: '1px solid #f0f0f0' }}>
          <Button type="text" icon={<SettingOutlined />} block onClick={() => setSettingsOpen(true)}>
            设置
          </Button>
        </div>
      </Sider>
      <Layout>
        <Content style={{ padding: 24, overflow: 'auto', height: '100vh' }}>
          <Outlet />
        </Content>
      </Layout>

      {/* 全局 AI 助手悬浮球 */}
      <FloatButton
        type="primary"
        icon={<MessageOutlined />}
        tooltip="AI 助手"
        onClick={() => setChatOpen(true)}
      />

      {/* AI 助手抽屉 */}
      <Drawer
        title="AI 助手"
        placement="right"
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        width={480}
        styles={{ body: { height: 'calc(100vh - 55px)', padding: 16 } }}
      >
        <ChatPanel />
      </Drawer>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Layout>
  )
}

export default MainLayout
