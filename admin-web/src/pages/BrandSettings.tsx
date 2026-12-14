import { useEffect, useState } from 'react'
import { Card, Form, Input, Button, ColorPicker, Row, Col, App } from 'antd'
import { api } from '../api'
import { Brand } from '../types'

export default function BrandSettings() {
  const [form] = Form.useForm()
  const [brand, setBrand] = useState<Brand | null>(null)
  const [saving, setSaving] = useState(false)
  const { message } = App.useApp()

  useEffect(() => {
    api<Brand>('GET', '/api/tenant/brand')
      .then((b) => {
        setBrand(b)
        form.setFieldsValue({ ...b, brandColor: b.brandColor || '#0F766E' })
      })
      .catch((e) => message.error(e.message))
  }, [])

  const save = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const body = {
        ...values,
        brandColor: typeof values.brandColor === 'string' ? values.brandColor : values.brandColor?.toHexString?.() || '#0F766E'
      }
      await api('PUT', '/api/tenant/brand', body)
      message.success('品牌设置已保存，小程序品牌馆即时生效')
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title='品牌资料（小程序品牌馆展示）' extra={<span style={{ color: '#94A3B8' }}>标识：{brand?.slug}</span>} style={{ maxWidth: 760 }}>
      <Form form={form} layout='vertical'>
        <Form.Item name='name' label='品牌名称' rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name='slogan' label='品牌 Slogan'>
          <Input placeholder='如：深耕新疆十年，只做纯玩小团' />
        </Form.Item>
        <Form.Item name='description' label='品牌简介'>
          <Input.TextArea rows={4} />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name='brandColor' label='品牌主题色'>
              <ColorPicker showText />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name='logo' label='Logo 图片键名（可选）'>
              <Input placeholder='如 avatar-brand' />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name='contactWechat' label='咨询微信号'>
              <Input />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name='contactPhone' label='咨询电话'>
              <Input />
            </Form.Item>
          </Col>
        </Row>
        <Button type='primary' onClick={save} loading={saving}>保存品牌设置</Button>
      </Form>
    </Card>
  )
}
