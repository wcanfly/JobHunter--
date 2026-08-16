import { useEffect } from 'react'
import { Modal, Form, Input, Select, message } from 'antd'

interface Props {
  open: boolean
  onClose: () => void
}

function SettingsModal({ open, onClose }: Props): JSX.Element {
  const [form] = Form.useForm()

  useEffect(() => {
    if (open) {
      window.api.config.get().then((c) => form.setFieldsValue(c))
    }
  }, [open, form])

  const onSave = async (): Promise<void> => {
    const values = await form.validateFields()
    await window.api.config.set(values)
    message.success('设置已保存')
    onClose()
  }

  return (
    <Modal title="设置" open={open} onOk={onSave} onCancel={onClose} width={520}>
      <Form form={form} layout="vertical">
        <Form.Item
          name="deepseekApiKey"
          label="DeepSeek API Key"
          rules={[{ required: true, message: '请输入 API Key' }]}
        >
          <Input.Password placeholder="sk-..." />
        </Form.Item>
        <Form.Item name="deepseekModel" label="模型">
          <Select
            options={[
              { value: 'deepseek-chat', label: 'deepseek-chat（通用，快）' },
              { value: 'deepseek-reasoner', label: 'deepseek-reasoner（推理，慢）' }
            ]}
          />
        </Form.Item>
        <Form.Item name="deepseekBaseUrl" label="API 地址">
          <Input placeholder="https://api.deepseek.com" />
        </Form.Item>
        <Form.Item
          name="searchApiKey"
          label="搜索 API Key（Tavily，用于 Offer 评分联网抓评价）"
          extra="去 tavily.com 免费注册获取，每月有免费额度"
        >
          <Input.Password placeholder="tvly-..." />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default SettingsModal
