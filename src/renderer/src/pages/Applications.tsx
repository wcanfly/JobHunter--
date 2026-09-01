import { useEffect, useState } from 'react'
import { Table, Button, Modal, Form, Input, Select, Space, message, Tag, DatePicker, Popconfirm, Switch } from 'antd'
import { PlusOutlined, StarFilled, StarOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import type { ColumnsType } from 'antd/es/table'
import { Application, APPLICATION_STATUS } from '../types'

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

// 状态按「投递 → 录取」的推进顺序排序
const statusIndex = (s: string): number => APPLICATION_STATUS.indexOf(s)

// 空/非法日期统一排最后
const dateSortKey = (a: Application): string =>
  a.applied_at && /^\d{4}-\d{2}-\d{2}$/.test(a.applied_at) ? a.applied_at : '9999-12-31'

function Applications(): JSX.Element {
  const [list, setList] = useState<Application[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Application | null>(null)
  const [onlyImportant, setOnlyImportant] = useState(false)
  const [baseFilter, setBaseFilter] = useState<string[]>([])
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

  const openCreate = (): void => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: '待投递' })
    setModalOpen(true)
  }

  const openEdit = (r: Application): void => {
    setEditing(r)
    form.setFieldsValue({ ...r, applied_at: r.applied_at ? dayjs(r.applied_at) : null })
    setModalOpen(true)
  }

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields().catch(() => null)
    if (!values) return // 校验失败，antd 已在字段下方显示提示
    // 显式白名单 + 空值兜底，避免 undefined 传入数据库
    const payload = {
      company: values.company ?? '',
      title: values.title ?? '',
      status: values.status ?? '待投递',
      source: values.source ?? '',
      notes: values.notes ?? '',
      base: values.base ?? '',
      applied_at: values.applied_at ? values.applied_at.format('YYYY-MM-DD') : ''
    }
    try {
      if (editing) {
        await window.api.db.update('applications', editing.id, payload)
        message.success('已更新')
      } else {
        await window.api.db.insert('applications', payload)
        message.success('已创建')
      }
      setModalOpen(false)
      load()
    } catch (e) {
      message.error(`保存失败：${(e as Error).message}`)
    }
  }

  const onRemove = async (id: number): Promise<void> => {
    await window.api.db.remove('applications', id)
    message.success('已删除')
    load()
  }

  const toggleImportant = async (a: Application): Promise<void> => {
    await window.api.db.update('applications', a.id, { important: a.important ? 0 : 1 })
    load()
  }

  const columns: ColumnsType<Application> = [
    {
      title: '公司',
      dataIndex: 'company',
      width: 180,
      render: (c: string, r: Application) => (
        <Space size={2}>
          <Button
            type="text"
            size="small"
            style={{ padding: 0 }}
            icon={
              r.important ? (
                <StarFilled style={{ color: '#faad14' }} />
              ) : (
                <StarOutlined style={{ color: '#ccc' }} />
              )
            }
            onClick={() => toggleImportant(r)}
          />
          <span style={{ fontWeight: 600, color: r.status === '终止流程' ? '#999' : undefined }}>{c}</span>
        </Space>
      )
    },
    {
      title: '岗位',
      dataIndex: 'title',
      render: (t: string, r: Application) => (
        <span style={{ color: r.status === '终止流程' ? '#999' : '#333' }}>{t || '（未填岗位）'}</span>
      )
    },
    {
      title: 'Base 地',
      dataIndex: 'base',
      width: 120,
      render: (b: string, r: Application) => (
        <span style={{ color: r.status === '终止流程' ? '#bbb' : '#666' }}>{b || '-'}</span>
      )
    },
    {
      title: '投递状态',
      dataIndex: 'status',
      width: 120,
      sorter: (a, b) => statusIndex(a.status) - statusIndex(b.status),
      render: (s: string) => <Tag color={STATUS_COLOR[s]}>{s}</Tag>
    },
    {
      title: '投递日期',
      dataIndex: 'applied_at',
      width: 140,
      sorter: (a, b) => dateSortKey(a).localeCompare(dateSortKey(b)),
      render: (d: string) => d || '-'
    },
    {
      title: '操作',
      width: 120,
      render: (_: unknown, r: Application) => (
        <Space size={12}>
          <a onClick={() => openEdit(r)}>编辑</a>
          <Popconfirm title="确认删除这条投递？" onConfirm={() => onRemove(r.id)}>
            <a style={{ color: '#ff4d4f' }}>删除</a>
          </Popconfirm>
        </Space>
      )
    }
  ]

  // Base 地筛选项（去重、去空）
  const baseOptions = Array.from(new Set(list.map((a) => a.base).filter(Boolean))).map((b) => ({
    value: b,
    label: b
  }))

  // 组合筛选：只看重点 + Base 地
  const dataSource = list.filter((a) => {
    if (onlyImportant && !a.important) return false
    if (baseFilter.length > 0 && !baseFilter.includes(a.base)) return false
    return true
  })

  return (
    <div>
      <div
        style={{
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 600 }}>投递看板</span>
        <Space size={12} wrap>
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Base 地筛选"
            style={{ minWidth: 180 }}
            options={baseOptions}
            value={baseFilter}
            onChange={setBaseFilter}
          />
          <Space size={6}>
            <Switch checked={onlyImportant} onChange={setOnlyImportant} size="small" />
            <span style={{ color: '#666' }}>只看重点</span>
          </Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增投递
          </Button>
        </Space>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={dataSource}
        columns={columns}
        size="small"
        pagination={{
          pageSize: 30,
          showSizeChanger: false,
          showTotal: (t) => `共 ${t} 条`
        }}
      />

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
            <Form.Item name="title" label="岗位" rules={[{ required: true, message: '请输入岗位名' }]}>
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
            <Form.Item
              name="applied_at"
              label="投递日期"
              rules={[{ required: true, message: '请选择投递日期' }]}
            >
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
