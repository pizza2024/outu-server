import { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Modal, Form, Input, Select, Space, App } from 'antd'
import { PlusOutlined, EditOutlined } from '@ant-design/icons'
import { api } from '../api'
import { Member, Team } from '../types'

export default function Teams() {
  const [teams, setTeams] = useState<Team[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Team | 'new' | null>(null)
  const [form] = Form.useForm()
  const { message } = App.useApp()

  const load = async () => {
    setLoading(true)
    try {
      const [t, m] = await Promise.all([api<Team[]>('GET', '/api/tenant/teams'), api<Member[]>('GET', '/api/tenant/members')])
      setTeams(t); setMembers(m)
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openForm = (team: Team | 'new') => {
    setEditing(team)
    if (team === 'new') {
      form.setFieldsValue({ name: '', service_cities: [], leader_id: undefined })
    } else {
      form.setFieldsValue({ name: team.name, service_cities: team.serviceCities || [], leader_id: team.leaderId || undefined })
    }
  }

  const save = async () => {
    const values = await form.validateFields()
    try {
      if (editing === 'new') {
        await api('POST', '/api/tenant/teams', values)
      } else if (editing) {
        await api('PUT', `/api/tenant/teams/${editing.id}`, values)
      }
      message.success('团队已保存')
      setEditing(null)
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const toggle = async (team: Team) => {
    try {
      await api('PUT', `/api/tenant/teams/${team.id}`, { status: team.status === 'active' ? 'disabled' : 'active' })
      message.success('操作成功')
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card title={`地接团队（${teams.length}）`} extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => openForm('new')}>新建团队</Button>}>
      <Table<Team>
        rowKey='id'
        loading={loading}
        dataSource={teams}
        pagination={false}
        columns={[
          { title: '团队名称', dataIndex: 'name', render: (v) => <b>{v}</b> },
          { title: '队长', render: (_, t) => t.leader ? <div>{t.leader.nickname}<div style={{ color: '#94A3B8', fontSize: 12 }}>{t.leader.phone}</div></div> : <span style={{ color: '#94A3B8' }}>未设置</span> },
          { title: '成员数', render: (_, t) => `${t.member_count || 0} 人`, width: 90 },
          { title: '服务城市', render: (_, t) => <Space size={4} wrap>{(t.serviceCities || []).map((c) => <Tag key={c}>{c}</Tag>)}</Space> },
          { title: '状态', dataIndex: 'status', width: 90, render: (s) => <Tag color={s === 'active' ? 'green' : 'red'}>{s === 'active' ? '正常' : '停用'}</Tag> },
          {
            title: '操作',
            width: 150,
            render: (_, t) => (
              <Space>
                <Button size='small' type='link' icon={<EditOutlined />} onClick={() => openForm(t)}>编辑</Button>
                <Button size='small' type='link' danger={t.status === 'active'} onClick={() => Modal.confirm({ title: `确认${t.status === 'active' ? '停用' : '启用'}该团队？`, onOk: () => toggle(t) })}>
                  {t.status === 'active' ? '停用' : '启用'}
                </Button>
              </Space>
            )
          }
        ]}
      />
      <Modal title={editing === 'new' ? '新建地接团队' : '编辑地接团队'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout='vertical'>
          <Form.Item name='name' label='团队名称' rules={[{ required: true, message: '请输入团队名称' }]}>
            <Input placeholder='如：伊犁地接一队' />
          </Form.Item>
          <Form.Item name='service_cities' label='服务城市（输入后回车添加）'>
            <Select mode='tags' placeholder='如：伊宁、赛里木湖、那拉提' tokenSeparators={[',', '，']} />
          </Form.Item>
          <Form.Item name='leader_id' label='指定队长（需先加入该团队）'>
            <Select
              allowClear
              placeholder='暂不指定'
              options={members
                .filter((m) => m.status === 'active' && (editing === 'new' || m.team?.id === (editing as Team)?.id))
                .map((m) => ({ value: m.userId, label: `${m.user.nickname}（${m.user.phone}）` }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
