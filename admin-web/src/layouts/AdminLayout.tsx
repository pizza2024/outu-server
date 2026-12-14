import { useState } from 'react'
import { Layout, Menu, Select, Tag, Dropdown, Avatar, Modal, Form, Input, App, Button, Space } from 'antd'
import {
  DashboardOutlined, ShoppingCartOutlined, FlagOutlined, TeamOutlined, UserOutlined,
  BgColorsOutlined, GlobalOutlined, LogoutOutlined, KeyOutlined, ProfileOutlined,
  BankOutlined, LineChartOutlined, ProductOutlined, SettingOutlined, PictureOutlined, FileTextOutlined, DatabaseOutlined, CloudUploadOutlined
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../store'
import { api } from '../api'
import { ROLE_LABELS } from '../constants'

const { Header, Sider, Content } = Layout

export default function AdminLayout() {
  const { session, activeMembership, role, tenantId, switchTenant, logout } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdForm] = Form.useForm()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()

  const items: any[] = []
  if (role === 'owner') {
    items.push(
      { key: '/dashboard', icon: <DashboardOutlined />, label: '经营概览' },
      { key: '/orders', icon: <ShoppingCartOutlined />, label: '订单派单' },
      { key: '/products', icon: <ProductOutlined />, label: '地接产品' },
      { key: '/teams', icon: <FlagOutlined />, label: '地接团队' },
      { key: '/members', icon: <TeamOutlined />, label: '成员账号' },
      { key: '/brand', icon: <BgColorsOutlined />, label: '品牌设置' }
    )
  } else if (role === 'leader') {
    items.push(
      { key: '/workbench', icon: <ShoppingCartOutlined />, label: '本队订单' },
      { key: '/guides', icon: <TeamOutlined />, label: '本队成员' }
    )
  } else if (role === 'member') {
    items.push({ key: '/workbench', icon: <ProfileOutlined />, label: '接待任务' })
  }
  if (session?.is_platform_admin) {
    items.push({
      type: 'group',
      label: '平台运营',
      children: [
        { key: '/overview', icon: <LineChartOutlined />, label: '平台概览' },
        { key: '/tenants', icon: <BankOutlined />, label: '老板品牌' },
        { key: '/platform-orders', icon: <ProfileOutlined />, label: '全部订单' }
      ]
    })
    items.push({
      type: 'group',
      label: '小程序内容',
      children: [
        { key: '/content/home', icon: <DashboardOutlined />, label: '首页运营' },
        { key: '/content/site', icon: <SettingOutlined />, label: '站点配置' },
        { key: '/content/taxonomy', icon: <GlobalOutlined />, label: '大区/目的地' },
        { key: '/content/routes', icon: <FlagOutlined />, label: '行程管理' },
        { key: '/content/notes', icon: <FileTextOutlined />, label: '笔记管理' },
        { key: '/content/group-products', icon: <ProductOutlined />, label: '轻奢小团' },
        { key: '/content/images', icon: <PictureOutlined />, label: '图片库' },
        { key: '/content/export', icon: <DatabaseOutlined />, label: '导出备份' },
        { key: '/content/releases', icon: <CloudUploadOutlined />, label: '发布版本' }
      ]
    })
  }

  const changePassword = async () => {
    const values = await pwdForm.validateFields()
    try {
      await api('POST', '/api/auth/change-password', { old_password: values.old_password, new_password: values.new_password })
      message.success('密码已修改')
      setPwdOpen(false)
      pwdForm.resetFields()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const selectedKey = location.pathname === '/' ? (role === 'owner' ? '/dashboard' : role === 'leader' || role === 'member' ? '/workbench' : '/overview') : location.pathname

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} width={220}>
        <div style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 17, fontWeight: 700, borderBottom: '1px solid #1E293B' }}>
          <GlobalOutlined style={{ marginRight: 8, color: '#10B981' }} />
          {!collapsed && '鸥途业务端'}
        </div>
        <Menu theme='dark' mode='inline' selectedKeys={[selectedKey]} items={items} onClick={({ key }) => navigate(key)} />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 16, borderBottom: '1px solid #EEF2F6' }}>
          <div style={{ flex: 1, fontSize: 17, fontWeight: 600 }}>
            {items.flatMap((i: any) => i.children || [i]).find((i: any) => i.key === selectedKey)?.label || '工作台'}
          </div>
          {(session?.memberships?.length || 0) > 1 ? (
            <Select value={tenantId} onChange={switchTenant} style={{ minWidth: 200 }} options={session!.memberships.map((m) => ({ value: m.tenant_id, label: m.tenant_name }))} />
          ) : activeMembership ? (
            <span style={{ color: '#64748B' }}>
              {activeMembership.tenant_name}
              {activeMembership.team_name && ` · ${activeMembership.team_name}`}
            </span>
          ) : null}
          <Dropdown
            menu={{
              items: [
                { key: 'pwd', icon: <KeyOutlined />, label: '修改密码', onClick: () => setPwdOpen(true) },
                { type: 'divider' },
                { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: logout }
              ]
            }}
          >
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: '#10B981' }} icon={<UserOutlined />} />
              <span>{session?.nickname}</span>
              {role && <Tag color='green'>{ROLE_LABELS[role]}</Tag>}
              {session?.is_platform_admin && <Tag color='purple'>平台超管</Tag>}
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ padding: 24, maxWidth: 1400, width: '100%', margin: '0 auto' }}>
          <Outlet />
        </Content>
      </Layout>

      <Modal title='修改密码' open={pwdOpen} onOk={changePassword} onCancel={() => setPwdOpen(false)} destroyOnClose>
        <Form form={pwdForm} layout='vertical'>
          <Form.Item name='old_password' label='原密码' rules={[{ required: true }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name='new_password' label='新密码（至少 6 位）' rules={[{ required: true, min: 6 }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name='confirm' label='确认新密码' dependencies={['new_password']} rules={[{ required: true }, ({ getFieldValue }) => ({
            validator(_, value) {
              return !value || getFieldValue('new_password') === value ? Promise.resolve() : Promise.reject(new Error('两次输入的密码不一致'))
            }
          })]}>
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  )
}
