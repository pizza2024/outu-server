import { useState } from 'react'
import { Button, Card, Form, Input, Typography, App } from 'antd'
import { LockOutlined, SafetyOutlined } from '@ant-design/icons'
import { api, storage } from '../api'
import { useAuth } from '../store'
import { Session } from '../types'

/** 首次登录（或密码被重置后）强制修改初始密码 */
export default function ForceChangePassword() {
  const { refreshMe, logout, session } = useAuth()
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)

  const onFinish = async (values: { old_password: string; new_password: string; confirm: string }) => {
    if (values.new_password !== values.confirm) {
      message.error('两次输入的新密码不一致')
      return
    }
    setLoading(true)
    try {
      const res = await api<Session>('POST', '/api/auth/change-password', {
        old_password: values.old_password,
        new_password: values.new_password
      })
      if (!res?.access_token) throw new Error((res as any)?.error || '修改失败')
      storage.saveSession(res)
      await refreshMe()
      message.success('密码已修改')
    } catch (e: any) {
      message.error(e.message || '修改失败')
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
      <Card style={{ width: 440, borderRadius: 16, boxShadow: '0 12px 40px rgba(15,118,110,.08)' }} bordered={false}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <SafetyOutlined style={{ fontSize: 40, color: '#10B981' }} />
          <Typography.Title level={4} style={{ marginTop: 12, marginBottom: 4 }}>
            请先修改初始密码
          </Typography.Title>
          <Typography.Text type='secondary'>
            {session?.nickname ? `${session.nickname}，` : ''}当前为初始/重置密码，修改后即可进入管理台
          </Typography.Text>
        </div>
        <Form layout='vertical' onFinish={onFinish}>
          <Form.Item name='old_password' label='当前密码' rules={[{ required: true, message: '请输入当前密码' }]}>
            <Input.Password size='large' prefix={<LockOutlined />} placeholder='请输入初始密码' />
          </Form.Item>
          <Form.Item name='new_password' label='新密码' rules={[{ required: true, min: 6, message: '新密码至少 6 位' }]}>
            <Input.Password size='large' prefix={<LockOutlined />} placeholder='至少 6 位' />
          </Form.Item>
          <Form.Item name='confirm' label='确认新密码' rules={[{ required: true, message: '请再次输入新密码' }]}>
            <Input.Password size='large' prefix={<LockOutlined />} placeholder='再次输入新密码' />
          </Form.Item>
          <Button type='primary' htmlType='submit' size='large' block loading={loading}>
            修改并进入管理台
          </Button>
          <Button type='link' block style={{ marginTop: 8 }} onClick={logout}>
            退出登录
          </Button>
        </Form>
      </Card>
    </div>
  )
}
