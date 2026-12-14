import { useEffect } from 'react'
import { Card, Form, Input, Button, Row, Col, App } from 'antd'
import { useContentBundle } from '../../hooks/useContentBundle'
import { ImageKeyField } from '../../components/ContentImage'
import ContentStatusBar from '../../components/ContentStatusBar'

export default function SiteConfigPage() {
  const { bundle, loading, saveFile } = useContentBundle()
  const [form] = Form.useForm()
  const { message } = App.useApp()

  useEffect(() => {
    if (bundle?.site) {
      form.setFieldsValue({
        brand: bundle.site.brand,
        wechat: bundle.site.consult?.wechat,
        qrcode: bundle.site.consult?.qrcode,
        agreement: bundle.site.agreement,
        privacy: bundle.site.privacy
      })
    }
  }, [bundle])

  const save = async () => {
    const v = await form.validateFields()
    try {
      await saveFile('site', {
        brand: v.brand,
        consult: { wechat: v.wechat, qrcode: v.qrcode },
        agreement: v.agreement,
        privacy: v.privacy
      })
      message.success('站点配置草稿已保存')
    } catch (e: any) {
      message.error(e.message)
    }
  }

  return (
    <Card title='站点配置（全局品牌、咨询弹窗与协议）' loading={loading} extra={null} style={{ maxWidth: 820 }}>
      <ContentStatusBar />
      <Form form={form} layout='vertical'>
        <Row gutter={16}>
          <Col span={12}><Form.Item name='brand' label='小程序品牌名' rules={[{ required: true }]}><Input /></Form.Item></Col>
          <Col span={12}><Form.Item name='wechat' label='顾问微信号' rules={[{ required: true }]}><Input /></Form.Item></Col>
        </Row>
        <ImageKeyField name='qrcode' label='咨询二维码图片键' placeholder='如 qrcode-consult' />
        <Form.Item name='agreement' label='用户协议' rules={[{ required: true }]}>
          <Input.TextArea rows={6} />
        </Form.Item>
        <Form.Item name='privacy' label='隐私政策' rules={[{ required: true }]}>
          <Input.TextArea rows={6} />
        </Form.Item>
        <Button type='primary' onClick={save}>保存站点配置</Button>
      </Form>
    </Card>
  )
}
