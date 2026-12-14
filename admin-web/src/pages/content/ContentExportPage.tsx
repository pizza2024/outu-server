import { App, Button, Card, Descriptions, Typography } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import { storage } from '../../api'

export default function ContentExportPage() {
  const { message } = App.useApp()
  const download = async () => {
    try {
      const response = await fetch('/api/admin/export', { headers: { authorization: `Bearer ${storage.getToken()}` } })
      if (!response.ok) throw new Error('导出失败')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `outu-content-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
      message.success('内容备份已下载')
    } catch (e: any) { message.error(e.message) }
  }
  return <Card title='导出备份' extra={<Button type='primary' icon={<DownloadOutlined />} onClick={download}>下载内容备份</Button>}>
    <Descriptions column={1} bordered>
      <Descriptions.Item label='备份范围'>首页运营、站点配置、大区、目的地、行程、笔记、轻奢小团</Descriptions.Item>
      <Descriptions.Item label='格式'>JSON，可保存到本地作为发布前备份</Descriptions.Item>
      <Descriptions.Item label='恢复方式'>当前版本可通过对应内容页面逐项导入/编辑；后续可增加一键恢复</Descriptions.Item>
    </Descriptions>
    <Typography.Paragraph type='secondary' style={{ marginTop: 20 }}>图片文件不包含在 JSON 中，备份中保留图片键名。图片请在“图片库”单独维护。</Typography.Paragraph>
  </Card>
}
