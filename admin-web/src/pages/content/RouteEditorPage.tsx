import { useEffect, useMemo, useState } from 'react'
import { App, Button, Card, Col, Collapse, Divider, Form, Input, InputNumber, Row, Space, Typography } from 'antd'
import { ArrowLeftOutlined, DeleteOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons'
import { useNavigate, useParams } from 'react-router-dom'
import { useContentBundle } from '../../hooks/useContentBundle'
import { api } from '../../api'
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges'
import ImagePicker from '../../components/ImagePicker'
import ContentStatusBar from '../../components/ContentStatusBar'

const lines = (value = '') => value.split('\n').map((item) => item.trim()).filter(Boolean)
const text = (value: string[] = []) => value.join('\n')

export default function RouteEditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { bundle, loading, saveFile } = useContentBundle()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [dirty, setDirty] = useState(false)
  useUnsavedChanges(dirty)
  useEffect(() => {
    if (!id || id === 'new') return
    api('POST', '/api/admin/locks', { file: 'routes', item_id: id }).catch((error: any) => message.warning(error.message))
    return () => { api('DELETE', '/api/admin/locks', { file: 'routes', item_id: id }).catch(() => {}) }
  }, [id])
  const route = useMemo(() => id && id !== 'new' ? bundle?.routes.find((item) => item.id === id) : null, [bundle, id])

  useEffect(() => {
    if (!bundle) return
    const source = route || { id: `route-${Date.now()}`, title: '', days: 1, cover: '', tags: [], highlights: [], cities: [], spot_carousel: [], day_plans: [] }
    form.setFieldsValue({ ...source, tagsText: text(source.tags), highlightsText: text(source.highlights), citiesText: text(source.cities), day_plans: (source.day_plans || []).map((day: any) => ({ ...day, periods: day.periods || [], spots: (day.spots || []).map((spot: any) => ({ ...spot, imagesText: text(spot.images) })) })) })
    setDirty(false)
  }, [bundle, id])

  const save = async () => {
    const value = await form.validateFields()
    const next = {
      ...value,
      tags: lines(value.tagsText),
      highlights: lines(value.highlightsText),
      cities: lines(value.citiesText),
      spot_carousel: value.spot_carousel || [],
      day_plans: (value.day_plans || []).map((day: any) => ({ ...day, periods: day.periods || [], spots: (day.spots || []).map((spot: any) => ({ ...spot, images: lines(spot.imagesText) })) }))
    }
    const list = [...(bundle?.routes || [])]
    const index = list.findIndex((item) => item.id === next.id)
    if (index >= 0) list[index] = next
    else list.push(next)
    try { await saveFile('routes', list); setDirty(false); message.success('行程草稿已保存'); navigate('/content/routes') } catch (e: any) { message.error(e.message) }
  }

  return <Space direction='vertical' size='middle' style={{ width: '100%' }}>
    <Space><Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/content/routes')}>返回行程列表</Button><Typography.Title level={3} style={{ margin: 0 }}>{route ? '编辑行程' : '新增行程'}</Typography.Title></Space>
    <ContentStatusBar dirty={dirty} />
    <Card loading={loading} extra={<Button type='primary' icon={<SaveOutlined />} onClick={save}>保存草稿</Button>}>
      <Form form={form} layout='vertical' onValuesChange={() => setDirty(true)}>
        <Row gutter={16}><Col span={5}><Form.Item name='id' label='内容 ID' rules={[{ required: true }]}><Input disabled={!!route} /></Form.Item></Col><Col span={13}><Form.Item name='title' label='行程标题' rules={[{ required: true }]}><Input placeholder='例如：新加坡亲子 6 日精选行程' /></Form.Item></Col><Col span={3}><Form.Item name='days' label='天数' rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col><Col span={3}><Form.Item name='cover' label='封面'><ImagePicker /></Form.Item></Col></Row>
        <Row gutter={16}><Col span={8}><Form.Item name='tagsText' label='服务标签（每行一个）'><Input.TextArea rows={3} /></Form.Item></Col><Col span={8}><Form.Item name='highlightsText' label='行程亮点（每行一个）'><Input.TextArea rows={3} /></Form.Item></Col><Col span={8}><Form.Item name='citiesText' label='涉及城市（每行一个）'><Input.TextArea rows={3} /></Form.Item></Col></Row>
        <Divider orientation='left'>特色景点轮播</Divider>
        <Form.List name='spot_carousel'>{(fields, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{fields.map((field) => <Card key={field.key} size='small'><Row gutter={12} align='middle'><Col span={7}><Form.Item name={[field.name, 'name']} label='景点名称' rules={[{ required: true }]}><Input /></Form.Item></Col><Col span={6}><Form.Item name={[field.name, 'city']} label='所属城市'><Input /></Form.Item></Col><Col span={8}><Form.Item name={[field.name, 'image']} label='景点图片'><ImagePicker /></Form.Item></Col><Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} /></Col></Row></Card>)}<Button type='dashed' icon={<PlusOutlined />} onClick={() => add({ name: '', city: '', image: '' })}>新增特色景点</Button></Space>}</Form.List>
        <Divider orientation='left'>逐日行程</Divider>
        <Form.List name='day_plans'>{(fields, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{fields.map((field) => <Collapse key={field.key} defaultActiveKey={fields.length > 1 ? [] : [String(field.key)]} items={[{ key: String(field.key), label: `第 ${field.name + 1} 天`, extra: <Button danger type='link' onClick={(event) => { event.stopPropagation(); remove(field.name) }}>删除</Button>, children: <DayFields field={field} /> }]} />)}<Button type='dashed' block icon={<PlusOutlined />} onClick={() => add({ day: fields.length + 1, city: '', spot_count: 0, activity_count: 0, periods: [], spots: [] })}>新增一天</Button></Space>}</Form.List>
      </Form>
    </Card>
  </Space>
}

function DayFields({ field }: { field: any }) {
  return <><Row gutter={12}><Col span={6}><Form.Item name={[field.name, 'day']} label='第几天'><InputNumber min={1} /></Form.Item></Col><Col span={6}><Form.Item name={[field.name, 'city']} label='城市'><Input /></Form.Item></Col><Col span={6}><Form.Item name={[field.name, 'spot_count']} label='景点数量'><InputNumber min={0} /></Form.Item></Col><Col span={6}><Form.Item name={[field.name, 'activity_count']} label='活动数量'><InputNumber min={0} /></Form.Item></Col></Row><Divider orientation='left' plain>时段安排</Divider><Form.List name={[field.name, 'periods']}>{(periods, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{periods.map((period) => <Row key={period.key} gutter={12}><Col span={5}><Form.Item name={[period.name, 'label']} label='时段'><Input placeholder='上午/下午/特别推荐' /></Form.Item></Col><Col span={17}><Form.Item name={[period.name, 'text']} label='安排内容'><Input.TextArea rows={2} /></Form.Item></Col><Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(period.name)} /></Col></Row>)}<Button type='link' onClick={() => add({ label: '上午', text: '' })}>+ 新增时段</Button></Space>}</Form.List><Divider orientation='left' plain>景点详情</Divider><Form.List name={[field.name, 'spots']}>{(spots, { add, remove }) => <Space direction='vertical' style={{ width: '100%' }}>{spots.map((spot) => <Card key={spot.key} size='small'><Row gutter={12}><Col span={7}><Form.Item name={[spot.name, 'name']} label='景点名称'><Input /></Form.Item></Col><Col span={15}><Form.Item name={[spot.name, 'description']} label='景点描述'><Input.TextArea rows={2} /></Form.Item></Col><Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(spot.name)} /></Col><Col span={24}><Form.Item name={[spot.name, 'imagesText']} label='图片键（每行一个）'><Input.TextArea rows={2} /></Form.Item></Col></Row></Card>)}<Button type='link' onClick={() => add({ name: '', description: '', imagesText: '' })}>+ 新增景点详情</Button></Space>}</Form.List></>
}
