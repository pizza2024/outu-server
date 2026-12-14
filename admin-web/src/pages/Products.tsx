import { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Modal, Form, Input, InputNumber, Select, Space, Row, Col, App } from 'antd'
import { PlusOutlined, EditOutlined, MinusCircleOutlined } from '@ant-design/icons'
import { api } from '../api'
import { yuan } from '../constants'
import { Product, Team } from '../types'

export default function Products() {
  const [products, setProducts] = useState<Product[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [form] = Form.useForm()
  const { message } = App.useApp()

  const load = async () => {
    setLoading(true)
    try {
      const [p, t] = await Promise.all([api<Product[]>('GET', '/api/tenant/products'), api<Team[]>('GET', '/api/tenant/teams')])
      setProducts(p); setTeams(t)
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openForm = (p: Product | 'new') => {
    setEditing(p)
    if (p === 'new') {
      form.setFieldsValue({ title: '', days: 5, price: undefined, cover: 'note-lijiang', locationLabel: '', teamId: undefined, serviceCities: [], highlights: [], includes: [], excludes: [], dayPlans: [{ day: 1, title: '第 1 天', text: '' }] })
    } else {
      form.setFieldsValue({ ...p, price: p.priceCents / 100, teamId: p.teamId || undefined, dayPlans: p.dayPlans || [] })
    }
  }

  const save = async () => {
    const values = await form.validateFields()
    try {
      if (editing === 'new') {
        await api('POST', '/api/tenant/products', values)
      } else if (editing) {
        await api('PUT', `/api/tenant/products/${editing.id}`, values)
      }
      message.success('产品已保存')
      setEditing(null)
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const toggle = async (p: Product) => {
    try {
      await api('POST', `/api/tenant/products/${p.id}/status`, { status: p.status === 'published' ? 'off' : 'published' })
      message.success(p.status === 'published' ? '已下架' : '已上架，小程序可见')
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card title={`地接产品（${products.length}）`} extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => openForm('new')}>新建产品</Button>}>
      <Table<Product>
        rowKey='id'
        loading={loading}
        dataSource={products}
        pagination={false}
        columns={[
          { title: '产品标题', dataIndex: 'title', ellipsis: true, render: (v) => <b>{v}</b> },
          { title: '天数 / 单价', width: 130, render: (_, p) => <div>{p.days} 天<br /><b style={{ color: '#EF4444' }}>{yuan(p.priceCents)}</b>/人</div> },
          { title: '服务区域', dataIndex: 'locationLabel', width: 130 },
          { title: '默认团队', width: 150, render: (_, p) => p.team?.name || <span style={{ color: '#94A3B8' }}>下单后派单</span> },
          { title: '状态', width: 90, render: (_, p) => <Tag color={p.status === 'published' ? 'green' : 'gold'}>{p.status === 'published' ? '已上架' : p.status === 'off' ? '已下架' : '草稿'}</Tag> },
          {
            title: '操作',
            width: 150,
            render: (_, p) => (
              <Space>
                <Button size='small' type='link' icon={<EditOutlined />} onClick={() => openForm(p)}>编辑</Button>
                <Button size='small' type='link' onClick={() => toggle(p)}>{p.status === 'published' ? '下架' : '上架'}</Button>
              </Space>
            )
          }
        ]}
      />

      <Modal title={editing === 'new' ? '新建地接产品' : '编辑地接产品'} width={760} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout='vertical'>
          <Form.Item name='title' label='产品标题' rules={[{ required: true, message: '请输入产品标题' }]}>
            <Input placeholder='如：伊犁环线 6 日纯玩小团' />
          </Form.Item>
          <Row gutter={16}>
            <Col span={6}><Form.Item name='days' label='天数' rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name='price' label='单价（元/人）' rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={10}><Form.Item name='teamId' label='默认派单团队'><Select allowClear placeholder='不指定（下单后派单）' options={teams.map((t) => ({ value: t.id, label: t.name }))} /></Form.Item></Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}><Form.Item name='cover' label='封面图键名'><Input placeholder='如 note-lijiang' /></Form.Item></Col>
            <Col span={12}><Form.Item name='locationLabel' label='展示地点'><Input placeholder='如：新疆 · 伊犁' /></Form.Item></Col>
          </Row>
          <Form.Item name='serviceCities' label='服务城市'><Select mode='tags' tokenSeparators={[',', '，']} placeholder='输入城市名后回车' /></Form.Item>
          <Form.Item name='highlights' label='产品亮点（回车添加）'><Select mode='tags' placeholder='如：2-6 人纯玩小团、无购物' /></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name='includes' label='费用包含'><Select mode='tags' placeholder='回车添加一项' /></Form.Item></Col>
            <Col span={12}><Form.Item name='excludes' label='费用不含'><Select mode='tags' placeholder='回车添加一项' /></Form.Item></Col>
          </Row>
          <Form.Item label='逐日行程'>
            <Form.List name='dayPlans'>
              {(fields, { add, remove }) => (
                <Space direction='vertical' style={{ width: '100%' }}>
                  {fields.map((field, idx) => (
                    <div key={field.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#F8FAFC', padding: 12, borderRadius: 8 }}>
                      <Form.Item name={[field.name, 'day']} initialValue={idx + 1} noStyle>
                        <InputNumber min={1} style={{ width: 64 }} addonBefore='D' />
                      </Form.Item>
                      <Form.Item name={[field.name, 'title']} noStyle><Input style={{ width: 150 }} placeholder='当日标题' /></Form.Item>
                      <Form.Item name={[field.name, 'text']} noStyle rules={[{ required: true, message: '请输入行程描述' }]}>
                        <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder='行程描述' />
                      </Form.Item>
                      <MinusCircleOutlined onClick={() => remove(field.name)} style={{ color: '#94A3B8', marginTop: 8 }} />
                    </div>
                  ))}
                  <Button type='dashed' block icon={<PlusOutlined />} onClick={() => add({ day: fields.length + 1, title: `第 ${fields.length + 1} 天`, text: '' })}>
                    添加一天
                  </Button>
                </Space>
              )}
            </Form.List>
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
