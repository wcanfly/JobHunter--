import { useEffect, useState } from 'react'
import { Button, Modal, Form, Input, Select, Space, message, Tag, Empty, Spin, DatePicker } from 'antd'
import { PlusOutlined, StarFilled, StarOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { Application, APPLICATION_STATUS } from '../types'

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

function Applications(): JSX.Element {
  const [list, setList] = useState<Application[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Application | null>(null)
  const [form] = Form.useForm()

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setList((await window.api.db.list('applications')) as Application[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = (status?: string): void => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: status ?? '待投递' })
    setModalOpen(true)
  }

  const openEdit = (r: Application): void => {
    setEditing(r)
    form.setFieldsValue({ ...r, applied_at: r.applied_at ? dayjs(r.applied_at) : null })
    setModalOpen(true)
  }

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields()
    // 显式白名单，避免 id/created_at/salary 等未注册字段混入 update 的 SET
    const payload = {
      company: values.company,
      title: values.title,
      status: values.status,
      source: values.source,
      notes: values.notes,
      base: values.base,
      applied_at: values.applied_at ? values.applied_at.format('YYYY-MM-DD') : ''
    }
    if (editing) {
      await window.api.db.update('applications', editing.id, payload)
      message.success('已更新')
    } else {
      await window.api.db.insert('applications', payload)
      message.success('已创建')
    }
    setModalOpen(false)
    load()
  }

  const toggleImportant = async (a: Application): Promise<void> => {
    await window.api.db.update('applications', a.id, { important: a.important ? 0 : 1 })
    load()
  }

  // 列内按投递日期升序；空/非法日期统一排最后
  const sortKey = (a: Application): string => {
    const d = a.applied_at ?? ''
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '9999-12-31'
  }

  const byStatus = (status: string): Application[] =>
    list
      .filter((a) => a.status === status)
      .slice()
      .sort((x, y) => sortKey(x).localeCompare(sortKey(y)))

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>投递看板</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
          新增投递
        </Button>
      </div>

      <Spin spinning={loading}>
        <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 12 }}>
          {APPLICATION_STATUS.map((status) => {
            const items = byStatus(status)
            return (
              <div
                key={status}
                style={{
                  minWidth: 220,
                  background: '#f5f5f5',
                  borderRadius: 8,
                  padding: 8
                }}
              >
                <div
                  style={{
                    padding: '4px 8px',
                    fontWeight: 600,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <Tag color={STATUS_COLOR[status]}>{status}</Tag>
                  <span style={{ color: '#999' }}>{items.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {items.map((a) => {
                    const terminated = a.status === '终止流程'
                    const gray = terminated ? '#bbb' : '#999'
                    return (
                      <div
                        key={a.id}
                        onClick={() => openEdit(a)}
                        style={{
                          background: terminated ? '#fafafa' : a.important ? '#fffbe6' : '#fff',
                          borderRadius: 6,
                          padding: '10px 12px',
                          cursor: 'pointer',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                          borderLeft: a.important ? '3px solid #faad14' : '3px solid transparent',
                          position: 'relative'
                        }}
                      >
                        <Button
                          type="text"
                          size="small"
                          style={{ position: 'absolute', top: 4, right: 4, padding: 0, lineHeight: 1 }}
                          icon={
                            a.important ? (
                              <StarFilled style={{ color: '#faad14' }} />
                            ) : (
                              <StarOutlined style={{ color: '#ccc' }} />
                            )
                          }
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleImportant(a)
                          }}
                        />
                        <div
                          style={{ fontWeight: 600, color: terminated ? '#999' : undefined, paddingRight: 22 }}
                        >
                          {a.company}
                        </div>
                        <div style={{ color: terminated ? '#bbb' : '#666', fontSize: 13 }}>
                          {a.title || '（未填岗位）'}
                        </div>
                        {a.applied_at && (
                          <div style={{ color: gray, fontSize: 12, marginTop: 4 }}>📅 {a.applied_at}</div>
                        )}
                        {a.base && (
                          <div style={{ color: gray, fontSize: 12, marginTop: 4 }}>📍 {a.base}</div>
                        )}
                      </div>
                    )
                  })}
                  {items.length === 0 && (
                    <div style={{ padding: '12px 0' }}>
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={null} />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Spin>

      <Modal
        title={editing ? '编辑投递' : '新增投递'}
        open={modalOpen}
        onOk={onSave}
        onCancel={() => setModalOpen(false)}
        width={560}
      >
        <Form form={form} layout="vertical">
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="company" label="公司" rules={[{ required: true, message: '请输入公司名' }]}>
              <Input placeholder="如：字节跳动" style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="title" label="岗位">
              <Input placeholder="如：AI应用开发工程师" style={{ width: 240 }} />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="status" label="状态">
              <Select
                options={APPLICATION_STATUS.map((s) => ({ value: s, label: s }))}
                style={{ width: 160 }}
              />
            </Form.Item>
            <Form.Item name="applied_at" label="投递日期">
              <DatePicker style={{ width: 160 }} />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item name="base" label="Base 地">
              <Input placeholder="如：北京/上海/远程" style={{ width: 160 }} />
            </Form.Item>
            <Form.Item name="source" label="投递渠道">
              <Input placeholder="官网/Boss/内推" style={{ width: 160 }} />
            </Form.Item>
          </Space>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="面试安排、岗位要求、内推人等信息" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default Applications
