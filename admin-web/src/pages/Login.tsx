import { useState } from 'react'
import { Button, Card, Form, Input, Typography, App } from 'antd'
import { LockOutlined, MobileOutlined, GlobalOutlined } from '@ant-design/icons'
import { useAuth } from '../store'

export default function Login() {
  const { login } = useAuth()
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)

  const onFinish = async (values: { phone: string; password: string }) => {
    setLoading(true)
    try {
      const res = await login(values.phone.trim(), values.password)
      message.success(`欢迎回来，${res.nickname}`)
      window.location.href = '/console/'
    } catch (e: any) {
      message.error(e.message || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #ECFDF5 0%, #F8FAFC 55%, #F0FDFA 100%)',
        padding: 20
      }}
    >
      <Card style={{ width: 420, borderRadius: 16, boxShadow: '0 12px 40px rgba(15,118,110,.08)' }} bordered={false}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <GlobalOutlined style={{ fontSize: 40, color: '#10B981' }} />
          <Typography.Title level={3} style={{ marginTop: 12, marginBottom: 4 }}>
            鸥途 · 地接业务管理端
          </Typography.Title>
          <Typography.Text type='secondary'>平台方 / 老板 / 地接队长 / 导游 统一入口</Typography.Text>
        </div>
        <Form layout='vertical' onFinish={onFinish} initialValues={{ phone: '', password: '' }}>
          <Form.Item name='phone' label='手机号' rules={[{ required: true, pattern: /^1\d{10}$/, message: '请输入正确的手机号' }]}>
            <Input size='large' prefix={<MobileOutlined />} placeholder='请输入手机号' />
          </Form.Item>
          <Form.Item name='password' label='密码' rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password size='large' prefix={<LockOutlined />} placeholder='请输入密码' />
          </Form.Item>
          <Button type='primary' htmlType='submit' size='large' block loading={loading}>
            登 录
          </Button>
        </Form>
        <div style={{ marginTop: 20, padding: 12, background: '#F8FAFC', borderRadius: 8, fontSize: 12, lineHeight: 1.9 }}>
          <Typography.Text type='secondary'>
            <b>演示账号（密码均为 Demo@123456）：</b>
            <br />平台超管：13800000000
            <br />老板：13800000001（西域风光定制旅行）
            <br />队长：13800000002　导游：13800000003
          </Typography.Text>
        </div>
      </Card>
    </div>
  )
}
