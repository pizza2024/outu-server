import { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Modal, Form, Input, Select, Space, App } from 'antd'
import { PlusOutlined, EditOutlined, KeyOutlined } from '@ant-design/icons'
import { api } from '../api'
import { Member, Team } from '../types'
import { ROLE_LABELS } from '../constants'

export default function Members() {
  const [members, setMembers] = useState<Member[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Member | 'new' | null>(null)
  const [form] = Form.useForm()
  const { message } = App.useApp()

  const load = async () => {
    setLoading(true)
    try {
      const [m, t] = await Promise.all([api<Member[]>('GET', '/api/tenant/members'), api<Team[]>('GET', '/api/tenant/teams')])
      setMembers(m); setTeams(t)
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openForm = (m: Member | 'new') => {
    setEditing(m)
    if (m === 'new') {
      form.setFieldsValue({ phone: '', password: '123456', nickname: '', role: 'member', team_id: undefined })
    } else {
      form.setFieldsValue({ nickname: m.user.nickname, role: m.role, team_id: m.teamId || undefined })
    }
  }

  const save = async () => {
    const values = await form.validateFields()
    try {
      if (editing === 'new') {
        await api('POST', '/api/tenant/members', values)
        message.success(`账号已创建，初始密码：${values.password}`)
      } else if (editing) {
        await api('PUT', `/api/tenant/members/${editing.id}`, values)
        message.success('成员信息已更新')
      }
      setEditing(null)
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const resetPassword = async (m: Member) => {
    try {
      await api('POST', `/api/tenant/members/${m.id}/reset-password`, { password: '123456' })
      message.success('密码已重置为 123456')
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const toggle = async (m: Member) => {
    try {
      await api('PUT', `/api/tenant/members/${m.id}`, { status: m.status === 'active' ? 'disabled' : 'active' })
      message.success('操作成功')
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card title={`成员账号（${members.length}）`} extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => openForm('new')}>分配成员账号</Button>}>
      <Table<Member>
        rowKey='id'
        loading={loading}
        dataSource={members}
        pagination={false}
        columns={[
          {
            title: '成员',
            render: (_, m) => (
              <div>
                <b>{m.user.nickname}</b>
                {m.user.mustChangePassword && <div style={{ color: '#D97706', fontSize: 12 }}>待修改初始密码</div>}
              </div>
            )
          },
          { title: '登录手机号', render: (_, m) => m.user.phone },
          { title: '角色', width: 110, render: (_, m) => <Tag color={m.role === 'owner' ? 'green' : m.role === 'leader' ? 'blue' : 'default'}>{ROLE_LABELS[m.role]}</Tag> },
          { title: '所属团队', render: (_, m) => (m.role === 'owner' ? '全部团队' : m.team?.name || '-') },
          { title: '状态', width: 90, render: (_, m) => <Tag color={m.status === 'active' ? 'green' : 'red'}>{m.status === 'active' ? '正常' : '停用'}</Tag> },
          {
            title: '操作',
            width: 240,
            render: (_, m) => (
              <Space size={0}>
                <Button size='small' type='link' icon={<EditOutlined />} onClick={() => openForm(m)}>调整</Button>
                <Button size='small' type='link' icon={<KeyOutlined />} onClick={() => Modal.confirm({ title: '重置为默认密码 123456？', onOk: () => resetPassword(m) })}>重置密码</Button>
                {m.role !== 'owner' && (
                  <Button size='small' type='link' danger={m.status === 'active'} onClick={() => toggle(m)}>
                    {m.status === 'active' ? '停用' : '启用'}
                  </Button>
                )}
              </Space>
            )
          }
        ]}
      />

      <Modal title={editing === 'new' ? '分配成员账号' : '调整成员角色 / 团队'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout='vertical'>
          {editing === 'new' && (
            <>
              <Form.Item name='phone' label='登录手机号' rules={[{ required: true, pattern: /^1\d{10}$/, message: '请输入 11 位手机号' }]}>
                <Input />
              </Form.Item>
              <Form.Item name='password' label='初始密码' rules={[{ required: true, min: 6 }]}>
                <Input.Password />
              </Form.Item>
            </>
          )}
          <Form.Item name='nickname' label='姓名 / 昵称'><Input /></Form.Item>
          <Form.Item name='role' label='角色' rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'leader', label: '队长' },
                { value: 'member', label: '组员/导游' },
                ...(editing !== 'new' ? [{ value: 'owner', label: '老板' }] : [])
              ]}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.role !== cur.role}>
            {({ getFieldValue }) => getFieldValue('role') !== 'owner' && (
              <Form.Item name='team_id' label='所属团队' rules={[{ required: true, message: '请选择团队' }]}>
                <Select options={teams.filter((t) => t.status === 'active').map((t) => ({ value: t.id, label: t.name }))} />
              </Form.Item>
            )}
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
