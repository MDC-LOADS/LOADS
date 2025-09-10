import { Button, Card, Form, Input, InputNumber, Space, Typography, message, Tag } from 'antd'
import { useEffect, useState } from 'react'

type ClientConfig = { host?: string; port?: number; username?: string; password?: string; fetchSize?: number; timeout?: number }

export default function Login() {
  const [form] = Form.useForm<ClientConfig>()
  const [logged, setLogged] = useState(false)

  useEffect(() => {
    const raw = localStorage.getItem('ced-client-config')
    if (raw) {
      try {
        const cfg = JSON.parse(raw)
        form.setFieldsValue(cfg)
        setLogged(true)
      } catch {}
    } else {
      form.setFieldsValue({ host: '127.0.0.1', port: 6667, username: 'root', password: 'root' })
    }
  }, [])

  const onFinish = (v: ClientConfig) => {
    localStorage.setItem('ced-client-config', JSON.stringify(v))
    setLogged(true)
    // 通知全局状态（头部小圆点）更新
    window.dispatchEvent(new Event('ced-login-updated'))
    message.success('连接信息已保存（后续请求将携带覆盖头）')
  }

  const reset = () => {
    localStorage.removeItem('ced-client-config')
    setLogged(false)
    window.dispatchEvent(new Event('ced-login-updated'))
    message.info('已清除登录信息')
  }

  return (
    <div>
      <Typography.Title level={3}>登录/连接设置</Typography.Title>
      <Card>
        <Space style={{ marginBottom: 12 }}>
          <span>状态：</span>
          {logged ? <Tag color="green">已登录</Tag> : <Tag>未登录</Tag>}
        </Space>
        <Form form={form} layout="vertical" onFinish={onFinish}>
          <Form.Item label="IoTDB IP" name="host" rules={[{ required: true }]}>
            <Input placeholder="127.0.0.1" />
          </Form.Item>
          <Form.Item label="IoTDB 端口" name="port" rules={[{ required: true }]}>
            <InputNumber min={1} max={65535} style={{ width: 200 }} placeholder="6667" />
          </Form.Item>
          <Form.Item label="用户名" name="username" rules={[{ required: true }]}>
            <Input placeholder="root" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true }]}>
            <Input.Password placeholder="root" />
          </Form.Item>
          <Form.Item label="Fetch Size (可选)" name="fetchSize">
            <InputNumber min={1} style={{ width: 200 }} />
          </Form.Item>
          <Form.Item label="Query Timeout ms (可选)" name="timeout">
            <InputNumber min={0} style={{ width: 200 }} />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit">保存</Button>
            <Button onClick={reset}>清除</Button>
          </Space>
        </Form>
        <Typography.Paragraph className="mt-4 text-gray-500">
          保存后，前端请求会携带 X-IOTDB-* 头覆盖后端 IoTDB 连接信息。默认值 host=127.0.0.1, port=6667, 用户/密码=root/root。
        </Typography.Paragraph>
      </Card>
    </div>
  )
}
