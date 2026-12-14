import { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Modal, Form, Input, Select, Space, App, Typography } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { api } from '../api'
import { yuan, fmtDate } from '../constants'
import { Plan, PlatformTenant } from '../types'

export default function Tenants() {
  const [tenants, setTenants] = useState<PlatformTenant[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [renewTarget, setRenewTarget] = useState<PlatformTenant | null>(null)
  const [createForm] = Form.useForm()
  const [renewForm] = Form.useForm()
  const { message } = App.useApp()

  const load = async () => {
    const [t, p] = await Promise.all([api<PlatformTenant[]>('GET', '/api/platform/tenants'), api<Plan[]>('GET', '/api/platform/plans')])
    setTenants(t); setPlans(p)
  }
  useEffect(() => { load().catch((e) => message.error(e.message)) }, [])

  const create = async () => {
    const values = await createForm.validateFields()
    try {
      const res = await api<{ initial_password?: string }>('POST', '/api/platform/tenants', values)
      if (res?.initial_password) {
        Modal.info({
          title: '老板品牌已开通',
          content: (
            <Typography.Paragraph copyable={{ text: `${values.owner_phone} ${res.initial_password}` }}>
              老板登录手机号：{values.owner_phone}
              <br />
              初始密码：{res.initial_password}
              <br />
              首次登录会要求修改密码。
            </Typography.Paragraph>
          ),
          okText: '我已保存'
        })
      } else {
        message.success('老板品牌已开通（该手机号已有账号，未重置密码）')
      }
      setCreateOpen(false)
      createForm.resetFields()
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const renew = async () => {
    const values = await renewForm.validateFields()
    try {
      await api('POST', `/api/platform/tenants/${renewTarget!.id}/subscribe`, values)
      message.success('续费成功')
      setRenewTarget(null)
      renewForm.resetFields()
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const toggle = async (t: PlatformTenant) => {
    try {
      await api('PUT', `/api/platform/tenants/${t.id}/status`, { status: t.status === 'active' ? 'disabled' : 'active' })
      message.success('操作成功')
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card title='老板品牌管理' extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>开通老板账号</Button>}>
      <Table<PlatformTenant>
        rowKey='id'
        dataSource={tenants}
        pagination={false}
        columns={[
          { title: '品牌名称', render: (_, t) => <div><b>{t.name}</b><div style={{ color: '#94A3B8', fontSize: 12 }}>slug: {t.slug}</div></div> },
          { title: '团队 / 成员', render: (_, t) => `${t._count.teams} 个团队 / ${t._count.memberships} 人` },
          { title: '产品 / 订单', render: (_, t) => `${t._count.products} 个产品 / ${t._count.orders} 单` },
          {
            title: '当前套餐',
            render: (_, t) => {
              const sub = t.subscriptions?.[0]
              return sub ? <div><Tag color='green'>{sub.plan?.name}</Tag><div style={{ color: '#94A3B8', fontSize: 12 }}>{fmtDate(sub.expiresAt)} 到期</div></div> : <Tag>未订阅</Tag>
            }
          },
          { title: '状态', dataIndex: 'status', width: 90, render: (s) => <Tag color={s === 'active' ? 'green' : 'red'}>{s === 'active' ? '正常' : '停用'}</Tag> },
          {
            title: '操作',
            width: 170,
            render: (_, t) => (
              <Space>
                <Button size='small' type='link' onClick={() => setRenewTarget(t)}>续费/加购</Button>
                <Button size='small' type='link' danger={t.status === 'active'} onClick={() => Modal.confirm({ title: `确认${t.status === 'active' ? '停用' : '启用'}该品牌？`, onOk: () => toggle(t) })}>
                  {t.status === 'active' ? '停用' : '启用'}
                </Button>
              </Space>
            )
          }
        ]}
      />

      <Modal title='开通老板品牌' open={createOpen} onOk={create} onCancel={() => setCreateOpen(false)} destroyOnClose>
        <Form form={createForm} layout='vertical' initialValues={{ plan_id: plans[0]?.id }}>
          <Form.Item name='name' label='品牌名称' rules={[{ required: true }]}><Input placeholder='如：西域风光定制旅行' /></Form.Item>
          <Form.Item name='slug' label='品牌标识 slug'><Input placeholder='如：xinjiang（留空自动生成）' /></Form.Item>
          <Form.Item name='owner_phone' label='老板手机号' rules={[{ required: true, pattern: /^1\d{10}$/, message: '请输入正确手机号' }]}><Input /></Form.Item>
          <Form.Item name='owner_nickname' label='老板昵称'><Input /></Form.Item>
          <Form.Item name='password' label='初始密码' extra='留空则自动生成随机密码，老板首次登录需修改' rules={[{ min: 6, message: '密码至少 6 位' }]}>
            <Input.Password placeholder='留空自动生成' autoComplete='new-password' />
          </Form.Item>
          <Form.Item name='plan_id' label='开通套餐'><Select options={plans.map((p) => ({ value: p.id, label: `${p.name}（${yuan(p.priceCents)}）` }))} /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`续费 / 加购套餐 · ${renewTarget?.name || ''}`} open={!!renewTarget} onOk={renew} onCancel={() => setRenewTarget(null)} destroyOnClose>
        <Form form={renewForm} layout='vertical'>
          <Form.Item name='plan_id' label='选择套餐（在当前到期时间上顺延）' rules={[{ required: true }]}>
            <Select options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.durationDays} 天 · ${yuan(p.priceCents)}` }))} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
