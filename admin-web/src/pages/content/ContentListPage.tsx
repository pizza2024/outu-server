import { useEffect, useState } from 'react'
import type { Key } from 'react'
import { useNavigate } from 'react-router-dom'
import { App, Button, Card, Col, Divider, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tag } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { useContentBundle } from '../../hooks/useContentBundle'
import { api } from '../../api'
import ContentImage, { ImageKeyField } from '../../components/ContentImage'
import ContentStatusBar from '../../components/ContentStatusBar'

const splitLines = (value = '') => value.split('\n').map((item) => item.trim()).filter(Boolean)
const joinLines = (value: string[] = []) => value.join('\n')

export default function ContentListPage({ kind }: { kind: 'routes' | 'notes' | 'groupProducts' }) {
  const { bundle, loading, saveFile } = useContentBundle()
  const { message } = App.useApp()
  const [editing, setEditing] = useState<any | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Key[]>([])
  const [form] = Form.useForm()
  const navigate = useNavigate()
  const [productOptions, setProductOptions] = useState<Array<{ value: string; label: string }>>([])

  useEffect(() => {
    if (kind !== 'groupProducts') return
    api<Array<{ id: string; title: string; status: string; tenant?: { name: string } }>>('GET', '/api/platform/products')
      .then((list) => setProductOptions(list.map((p) => ({
        value: p.id,
        label: `${p.tenant?.name || '未知品牌'}｜${p.title}${p.status === 'published' ? '' : `（${p.status === 'off' ? '已下架' : '草稿'}）`}`
      }))))
      .catch(() => setProductOptions([]))
  }, [kind])
  const list = bundle ? (kind === 'routes' ? bundle.routes : kind === 'notes' ? bundle.notes : bundle.groupProducts) : []
  const visibleList = list.filter((item) => `${item.title || ''} ${item.location_tag || ''} ${item.location_label || ''} ${(item.cities || []).join(' ')}`.toLowerCase().includes(search.toLowerCase()))
  const title = kind === 'routes' ? '行程管理' : kind === 'notes' ? '笔记管理' : '轻奢小团'

  useEffect(() => {
    if (!editing) return
    if (editing === 'new') {
      form.setFieldsValue(kind === 'routes' ? newRoute() : kind === 'notes' ? newNote() : newGroupProduct())
    } else {
      const value = { ...editing }
      if (kind === 'routes') {
        value.tagsText = joinLines(value.tags)
        value.highlightsText = joinLines(value.highlights)
        value.citiesText = joinLines(value.cities)
        value.spot_carousel = value.spot_carousel || []
        value.day_plans = (value.day_plans || []).map((day: any) => ({ ...day, periods: day.periods || [], spots: (day.spots || []).map((spot: any) => ({ ...spot, imagesText: joinLines(spot.images) })) }))
      }
      if (kind === 'notes') value.follow_card = value.follow_card || {}
      if (kind === 'groupProducts') value.highlightsText = joinLines(value.highlights)
      form.setFieldsValue(value)
    }
  }, [editing, kind])

  const save = async () => {
    const value = await form.validateFields()
    const next = normalize(kind, value)
    const id = editing === 'new' ? next.id : editing.id
    const nextList = [...list]
    const index = nextList.findIndex((item) => item.id === id)
    if (index >= 0) nextList[index] = next
    else nextList.push(next)
    try {
      await saveFile(kind === 'groupProducts' ? 'group-products' : kind, nextList)
      message.success(`${title}已保存，点击顶部「发布」后小程序生效`)
      setEditing(null)
    } catch (e: any) { message.error(e.message) }
  }

  const remove = (item: any) => Modal.confirm({
    title: `删除「${item.title}」？`,
    onOk: async () => {
      await saveFile(kind === 'groupProducts' ? 'group-products' : kind, list.filter((entry) => entry.id !== item.id))
      message.success('已删除')
    }
  })

  const bulkDelete = async () => {
    await saveFile(kind === 'groupProducts' ? 'group-products' : kind, list.filter((item) => !selected.includes(item.id)))
    setSelected([])
    message.success(`已移除 ${selected.length} 条内容`)
  }

  return <Card title={title} loading={loading} extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => kind === 'routes' ? navigate('/content/routes/edit/new') : setEditing('new')}>新增{kind === 'routes' ? '行程' : kind === 'notes' ? '笔记' : '产品'}</Button>}>
    <ContentStatusBar />
    <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}><Input.Search allowClear value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`搜索${title}标题、地点或城市`} style={{ width: 360 }} /><Button danger disabled={!selected.length} onClick={bulkDelete}>批量移除（{selected.length}）</Button></Space>
    <Table rowKey='id' rowSelection={{ selectedRowKeys: selected, onChange: setSelected }} dataSource={visibleList} pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }} columns={columns(kind, setEditing, remove, navigate)} />
    <Modal title={`${editing === 'new' ? '新增' : '编辑'}${title}`} open={!!editing} onOk={save} onCancel={() => setEditing(null)} width={1000} destroyOnClose okText='保存草稿'>
      {kind === 'routes' ? <RouteForm form={form} /> : kind === 'notes' ? <NoteForm form={form} /> : <GroupProductForm form={form} productOptions={productOptions} />}
    </Modal>
  </Card>
}

function columns(kind: string, setEditing: (value: any) => void, remove: (value: any) => void, navigate: (path: string) => void): any[] {
  if (kind === 'routes') return [
    { title: '封面', render: (_: any, item: any) => <ContentImage imageKey={item.cover} /> },
    { title: '标题', dataIndex: 'title', render: (value: string) => <b>{value}</b> },
    { title: '天数', dataIndex: 'days', render: (value: number) => `${value}天` },
    { title: '城市', dataIndex: 'cities', render: (value: string[]) => value?.join(' / ') },
    actions(setEditing, remove, navigate, true)
  ]
  if (kind === 'notes') return [
    { title: '封面', render: (_: any, item: any) => <ContentImage imageKey={item.cover} /> },
    { title: '标题', dataIndex: 'title', render: (value: string) => <b>{value}</b> },
    { title: '作者', render: (_: any, item: any) => item.author?.name },
    { title: '点赞', dataIndex: 'likes' },
    { title: '定位', dataIndex: 'location_tag' },
    actions(setEditing, remove, navigate)
  ]
  return [
    { title: '封面', render: (_: any, item: any) => <ContentImage imageKey={item.cover} /> },
    { title: '标题', dataIndex: 'title', render: (value: string) => <b>{value}</b> },
    { title: '地区', dataIndex: 'location_label' },
    { title: '出发日期', dataIndex: 'depart_date' },
    { title: '价格', dataIndex: 'price', render: (value: number) => `¥${value}` },
    { title: '交易', width: 90, render: (_: any, item: any) => item.product_id ? <Tag color='green'>可下单</Tag> : <Tag>仅咨询</Tag> },
    actions(setEditing, remove, navigate)
  ]
}

function actions(setEditing: (value: any) => void, remove: (value: any) => void, navigate: (path: string) => void, route = false) {
  return { title: '操作', width: 170, render: (_: any, item: any) => <Space><Button type='link' icon={<EditOutlined />} onClick={() => route ? navigate(`/content/routes/edit/${item.id}`) : setEditing(item)}>编辑</Button><Button type='link' danger icon={<DeleteOutlined />} onClick={() => remove(item)}>删除</Button></Space> }
}

function BaseFields({ form, children }: { form: any; children?: React.ReactNode }) {
  return <><Row gutter={16}><Col span={12}><Form.Item name='id' label='ID' rules={[{ required: true }]}><Input /></Form.Item></Col><Col span={12}><Form.Item name='title' label='标题' rules={[{ required: true }]}><Input /></Form.Item></Col></Row>{children}</>
}

function RouteForm({ form }: { form: any }) {
  return <Form form={form} layout='vertical'><BaseFields form={form}><Row gutter={16}><Col span={6}><Form.Item name='days' label='天数' rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col><Col span={18}><ImageKeyField name='cover' label='封面图' /></Col></Row><Row gutter={16}><Col span={8}><Form.Item name='tagsText' label='标签（一行一条）'><Input.TextArea rows={3} /></Form.Item></Col><Col span={8}><Form.Item name='highlightsText' label='行程亮点（一行一条）'><Input.TextArea rows={3} /></Form.Item></Col><Col span={8}><Form.Item name='citiesText' label='城市（一行一条）'><Input.TextArea rows={3} /></Form.Item></Col></Row></BaseFields><Divider orientation='left'>特色景点轮播</Divider><Form.List name='spot_carousel'>{(fields, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{fields.map((field) => <Row key={field.key} gutter={12} align='middle'><Col span={6}><Form.Item name={[field.name, 'name']} label='景点名' rules={[{ required: true }]}><Input /></Form.Item></Col><Col span={6}><Form.Item name={[field.name, 'city']} label='城市'><Input /></Form.Item></Col><Col span={8}><ImageKeyField name={[field.name, 'image']} label='图片' /></Col><Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} /></Col></Row>)}<Button type='dashed' onClick={() => add({ name: '', city: '', image: '' })}>新增景点</Button></Space>}</Form.List><Divider orientation='left'>逐日行程</Divider><Form.List name='day_plans'>{(fields, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{fields.map((field) => <Card key={field.key} size='small' title={`第 ${field.name + 1} 天`} extra={<Button danger type='link' onClick={() => remove(field.name)}>删除</Button>}><Row gutter={12}><Col span={8}><Form.Item name={[field.name, 'day']} label='天数'><InputNumber min={1} /></Form.Item></Col><Col span={8}><Form.Item name={[field.name, 'city']} label='城市'><Input /></Form.Item></Col><Col span={8}><Form.Item name={[field.name, 'spot_count']} label='景点数'><InputNumber min={0} /></Form.Item></Col></Row><Form.List name={[field.name, 'periods']}>{(periods, periodOps) => <><b>上午/下午/推荐</b>{periods.map((period) => <Row key={period.key} gutter={12} align='middle'><Col span={6}><Form.Item name={[period.name, 'label']} label='时段'><Input /></Form.Item></Col><Col span={14}><Form.Item name={[period.name, 'text']} label='内容'><Input /></Form.Item></Col><Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => periodOps.remove(period.name)} /></Col></Row>)}<Button type='link' onClick={() => periodOps.add({ label: '上午', text: '' })}>新增时段</Button></>}</Form.List><Form.List name={[field.name, 'spots']}>{(spots, spotOps) => <><b>景点详情</b>{spots.map((spot) => <Card key={spot.key} size='small' style={{ marginTop: 8 }} extra={<Button danger type='link' onClick={() => spotOps.remove(spot.name)}>删除</Button>}><Row gutter={12}><Col span={8}><Form.Item name={[spot.name, 'name']} label='景点名'><Input /></Form.Item></Col><Col span={16}><Form.Item name={[spot.name, 'description']} label='描述'><Input /></Form.Item></Col><Col span={24}><Form.Item name={[spot.name, 'imagesText']} label='图片键（一行一条）'><Input.TextArea rows={2} /></Form.Item></Col></Row></Card>)}<Button type='link' onClick={() => spotOps.add({ name: '', description: '', imagesText: '' })}>新增景点详情</Button></>}</Form.List></Card>)}<Button type='dashed' onClick={() => add({ day: fields.length + 1, city: '', periods: [], spots: [] })}>新增一天</Button></Space>}</Form.List></Form>
}

function NoteForm({ form }: { form: any }) {
  return <Form form={form} layout='vertical'><BaseFields form={form}><Row gutter={16}><Col span={12}><ImageKeyField name='cover' label='封面图' /></Col><Col span={12}><Form.Item name='location_tag' label='定位标签'><Input /></Form.Item></Col></Row><Row gutter={16}><Col span={8}><Form.Item name='likes' label='点赞数'><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col><Col span={8}><Form.Item name={['author', 'name']} label='作者'><Input /></Form.Item></Col><Col span={8}><ImageKeyField name={['author', 'avatar']} label='作者头像' /></Col></Row><Form.Item name={['author', 'verified']} label='作者认证'><Select options={[{ value: true, label: '已认证' }, { value: false, label: '未认证' }]} /></Form.Item><Form.Item name='body' label='正文' rules={[{ required: true }]}><Input.TextArea rows={8} /></Form.Item><Divider orientation='left'>文末账号推荐</Divider><Row gutter={12}><Col span={8}><Form.Item name={['follow_card', 'name']} label='账号名'><Input /></Form.Item></Col><Col span={8}><Form.Item name={['follow_card', 'description']} label='介绍'><Input /></Form.Item></Col><Col span={8}><ImageKeyField name={['follow_card', 'avatar']} label='头像' /></Col></Row></BaseFields></Form>
}

function GroupProductForm({ form, productOptions }: { form: any; productOptions: Array<{ value: string; label: string }> }) {
  return <Form form={form} layout='vertical'><BaseFields form={form}><Row gutter={12}><Col span={6}><Form.Item name='days' label='天数'><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col><Col span={6}><ImageKeyField name='cover' label='封面图' /></Col><Col span={6}><Form.Item name='region_cat' label='地区分类'><Input /></Form.Item></Col><Col span={6}><Form.Item name='location_label' label='地点'><Input /></Form.Item></Col></Row><Row gutter={12}><Col span={6}><Form.Item name='depart_date' label='出发日期'><Input /></Form.Item></Col><Col span={6}><Form.Item name='group_size' label='小团人数'><Input /></Form.Item></Col><Col span={6}><Form.Item name='price' label='价格'><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col><Col span={6}><Form.Item name='price_tag' label='价格标签'><Input /></Form.Item></Col></Row><Form.Item name='product_id' label='关联业务产品（关联后小程序可直接下单）' extra='不关联则卡片仅展示，点击弹出在线咨询'><Select allowClear showSearch optionFilterProp='label' placeholder='选择要关联的可售产品' options={productOptions} /></Form.Item><Form.Item name='highlightsText' label='产品亮点（一行一条）'><Input.TextArea rows={4} /></Form.Item></BaseFields></Form>
}

function newRoute() { return { id: `route-${Date.now()}`, title: '新行程', days: 1, cover: '', tagsText: '', highlightsText: '', citiesText: '', spot_carousel: [], day_plans: [] } }
function newNote() { return { id: `note-${Date.now()}`, title: '新笔记', cover: '', location_tag: '', likes: 0, body: '', author: { name: '', avatar: '', verified: false }, follow_card: {} } }
function newGroupProduct() { return { id: `group-${Date.now()}`, title: '新产品', days: 1, cover: '', region_cat: '', location_label: '', depart_date: '', group_size: '', highlightsText: '', price: 0, price_tag: '' } }

function normalize(kind: string, value: any) {
  if (kind === 'routes') return { ...value, tags: splitLines(value.tagsText), highlights: splitLines(value.highlightsText), cities: splitLines(value.citiesText), spot_carousel: value.spot_carousel || [], day_plans: (value.day_plans || []).map((day: any) => ({ ...day, periods: day.periods || [], spots: (day.spots || []).map((spot: any) => ({ ...spot, images: splitLines(spot.imagesText) })) })) }
  if (kind === 'groupProducts') return { ...value, highlights: splitLines(value.highlightsText) }
  return value
}
