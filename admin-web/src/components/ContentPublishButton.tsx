import { useState } from 'react'
import { App, Button } from 'antd'
import { CloudUploadOutlined } from '@ant-design/icons'
import { useContentBundle } from '../hooks/useContentBundle'

export default function ContentPublishButton() {
  const { publish } = useContentBundle()
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const submit = async () => {
    setLoading(true)
    try { await publish('统一后台发布'); message.success('内容已发布，游客端将读取新版本') } catch (e: any) { message.error(e.message) } finally { setLoading(false) }
  }
  return <Button loading={loading} icon={<CloudUploadOutlined />} onClick={submit}>发布线上版本</Button>
}
