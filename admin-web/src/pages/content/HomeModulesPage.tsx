import { useEffect } from 'react'
import { Card, Form, Input, Button, Switch, InputNumber, Select, Space, Row, Col, Divider, App } from 'antd'
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import { useContentBundle } from '../../hooks/useContentBundle'
import { ImageKeyField } from '../../components/ContentImage'
import ContentStatusBar from '../../components/ContentStatusBar'
import MobilePreview from '../../components/MobilePreview'

const LINK_OPTIONS = [
  { value: 'tab', label: 'tab（跳底部导航）' },
  { value: 'page', label: 'page（跳内页路径）' },
  { value: 'consult', label: 'consult（弹咨询窗）' },
  { value: 'none', label: 'none（无跳转）' }
]

export default function HomeModulesPage() {
  const { bundle, loading, saveFile } = useContentBundle()
  const [form] = Form.useForm()
  const { message } = App.useApp()

  useEffect(() => {
    if (bundle?.home) {
      const h = bundle.home
      form.setFieldsValue({
        banners: h.banners || [],
        services: h.services || [],
        kingkong: h.kingkong || [],
        cb_avatar: h.consult_banner?.avatar,
        cb_title: h.consult_banner?.title,
        cb_ticker: (h.consult_banner?.ticker || []).join('\n')
      })
    }
  }, [bundle])

  const save = async () => {
    const v = await form.validateFields()
    try {
      await saveFile('home', {
        banners: v.banners || [],
        services: v.services || [],
        kingkong: v.kingkong || [],
        consult_banner: {
          avatar: v.cb_avatar,
          title: v.cb_title,
          ticker: (v.cb_ticker || '').split('\n').map((s: string) => s.trim()).filter(Boolean)
        }
      })
      message.success('首页运营配置已保存并即时生效')
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card
      title='首页运营配置'
      loading={loading}
      extra={<Button type='primary' onClick={save}>保存草稿</Button>}
    >
      <ContentStatusBar />
      <Form form={form} layout='vertical'>
        <Divider orientation='left'>Banner 走马灯</Divider>
        <Form.List name='banners'>
          {(fields, { add, remove }) => (
            <Space direction='vertical' style={{ width: '100%' }}>
              {fields.map((f) => (
                <div key={f.key} style={{ background: '#F8FAFC', padding: 16, borderRadius: 10 }}>
                  <Row gutter={12}>
                    <Col span={6}><Form.Item name={[f.name, 'title']} label='标题' rules={[{ required: true }]}><Input /></Form.Item></Col>
                    <Col span={6}><Form.Item name={[f.name, 'subtitle']} label='副标题'><Input /></Form.Item></Col>
                    <Col span={6}><ImageKeyField name={[f.name, 'cover']} label='封面图' /></Col>
                    <Col span={6}>
                      <Form.Item name={[f.name, 'id']} label='ID' rules={[{ required: true }]}><Input /></Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={12} align='middle'>
                    <Col span={6}><Form.Item name={[f.name, 'link_type']} label='跳转类型'><Select options={LINK_OPTIONS} /></Form.Item></Col>
                    <Col span={6}><Form.Item name={[f.name, 'link_value']} label='链接值（tab 填 home/destinations/feed/groups/mine，page 填 /pages/xxx/xxx）'><Input /></Form.Item></Col>
                    <Col span={3}><Form.Item name={[f.name, 'sort']} label='排序'><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
                    <Col span={3}><Form.Item name={[f.name, 'enabled']} label='启用' valuePropName='checked'><Switch /></Form.Item></Col>
                    <Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} /></Col>
                  </Row>
                </div>
              ))}
              <Button type='dashed' block icon={<PlusOutlined />} onClick={() => add({ id: `bn-${Date.now()}`, title: '新 Banner', cover: 'banner-snow', link_type: 'tab', link_value: 'destinations', sort: fields.length + 1, enabled: true })}>
                新增 Banner
              </Button>
            </Space>
          )}
        </Form.List>

        <Divider orientation='left'>服务卡</Divider>
        <Form.List name='services'>
          {(fields, { add, remove }) => (
            <Space direction='vertical' style={{ width: '100%' }}>
              {fields.map((f) => (
                <div key={f.key} style={{ background: '#F8FAFC', padding: 16, borderRadius: 10 }}>
                  <Row gutter={12}>
                    <Col span={5}><Form.Item name={[f.name, 'title']} label='标题' rules={[{ required: true }]}><Input /></Form.Item></Col>
                    <Col span={5}><Form.Item name={[f.name, 'subtitle']} label='副标题'><Input /></Form.Item></Col>
                    <Col span={3}><Form.Item name={[f.name, 'icon']} label='图标 Emoji'><Input /></Form.Item></Col>
                    <Col span={3}><Form.Item name={[f.name, 'badge']} label='角标'><Input /></Form.Item></Col>
                    <Col span={4}><Form.Item name={[f.name, 'bg']} label='背景色'><Input placeholder='#F2F4F7' /></Form.Item></Col>
                    <Col span={4}><Form.Item name={[f.name, 'id']} label='ID' rules={[{ required: true }]}><Input /></Form.Item></Col>
                  </Row>
                  <Row gutter={12} align='middle'>
                    <Col span={6}><Form.Item name={[f.name, 'link_type']} label='跳转类型'><Select options={LINK_OPTIONS} /></Form.Item></Col>
                    <Col span={10}><Form.Item name={[f.name, 'link_value']} label='链接值'><Input /></Form.Item></Col>
                    <Col span={3}><Form.Item name={[f.name, 'enabled']} label='启用' valuePropName='checked'><Switch /></Form.Item></Col>
                    <Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} /></Col>
                  </Row>
                </div>
              ))}
              <Button type='dashed' block icon={<PlusOutlined />} onClick={() => add({ id: `svc-${Date.now()}`, title: '新服务', subtitle: '', icon: '✨', badge: '', bg: '#F2F4F7', link_type: 'none', link_value: '', enabled: true })}>
                新增服务卡
              </Button>
            </Space>
          )}
        </Form.List>

        <Divider orientation='left'>咨询滚动条</Divider>
        <Row gutter={16}>
          <Col span={8}><ImageKeyField name='cb_avatar' label='头像图片键' /></Col>
          <Col span={16}><Form.Item name='cb_title' label='标题' rules={[{ required: true }]}><Input /></Form.Item></Col>
        </Row>
        <Form.Item name='cb_ticker' label='滚动文案（一行一条）' rules={[{ required: true }]}>
          <Input.TextArea rows={4} />
        </Form.Item>

        <Divider orientation='left'>金刚区分类</Divider>
        <Form.List name='kingkong'>
          {(fields, { add, remove }) => (
            <Space direction='vertical' style={{ width: '100%' }}>
              {fields.map((f) => (
                <Row key={f.key} gutter={10} align='bottom'>
                  <Col span={2}><Form.Item name={[f.name, 'icon']} label='图标'><Input /></Form.Item></Col>
                  <Col span={3}><Form.Item name={[f.name, 'title']} label='名称' rules={[{ required: true }]}><Input /></Form.Item></Col>
                  <Col span={3}><Form.Item name={[f.name, 'bg']} label='背景色'><Input /></Form.Item></Col>
                  <Col span={4}><Form.Item name={[f.name, 'link_type']} label='跳转类型'><Select options={LINK_OPTIONS} /></Form.Item></Col>
                  <Col span={4}><Form.Item name={[f.name, 'link_value']} label='链接值'><Input /></Form.Item></Col>
                  <Col span={2}><Form.Item name={[f.name, 'sort']} label='排序'><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
                  <Col span={2}><Form.Item name={[f.name, 'enabled']} label='启用' valuePropName='checked'><Switch /></Form.Item></Col>
                  <Col span={2}><Button danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} /></Col>
                  <Form.Item name={[f.name, 'id']} hidden><Input /></Form.Item>
                </Row>
              ))}
              <Button type='dashed' block icon={<PlusOutlined />} onClick={() => add({ id: `kk-${Date.now()}`, title: '新分类', icon: '✨', bg: '#F2F4F7', link_type: 'none', link_value: '', sort: fields.length + 1, enabled: true })}>
                新增分类
              </Button>
            </Space>
          )}
        </Form.List>
      </Form>
      <Divider orientation='left'>实时预览</Divider>
      <MobilePreview home={bundle?.home} />
    </Card>
  )
}
