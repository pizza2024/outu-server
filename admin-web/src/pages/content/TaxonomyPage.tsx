import { useEffect, useMemo, useState } from 'react'
import { Card, Tabs, Table, Button, Modal, Form, Input, InputNumber, Select, Switch, Space, Tag, App } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { useContentBundle } from '../../hooks/useContentBundle'
import ContentImage, { ImageKeyField } from '../../components/ContentImage'
import ContentStatusBar from '../../components/ContentStatusBar'

export default function TaxonomyPage() {
  const { bundle, loading, saveFile } = useContentBundle()
  const { message } = App.useApp()
  const [destEditing, setDestEditing] = useState<any | 'new' | null>(null)
  const [regionEditing, setRegionEditing] = useState<any | 'new' | null>(null)
  const [destSearch, setDestSearch] = useState('')
  const [destSelected, setDestSelected] = useState<React.Key[]>([])
  const visibleDestinations = useMemo(() => (bundle?.destinations || []).filter((item) => `${item.name} ${item.id}`.toLowerCase().includes(destSearch.toLowerCase())), [bundle, destSearch])
  const [destForm] = Form.useForm()
  const [regionForm] = Form.useForm()

  useEffect(() => {
    if (!bundle) return
    if (destEditing === 'new') destForm.setFieldsValue({ id: `d-${Date.now()}`, name: '', cover: 'dest-singapore', region_id: bundle.regions[0]?.id, type: 'country', hot: false })
    else if (destEditing) destForm.setFieldsValue(destEditing)
    if (regionEditing === 'new') regionForm.setFieldsValue({ id: `r-${Date.now()}`, name: '', sort: 99 })
    else if (regionEditing) regionForm.setFieldsValue(regionEditing)
  }, [destEditing, regionEditing, bundle])

  const saveDest = async () => {
    const v = await destForm.validateFields()
    const list = [...bundle!.destinations]
    const idx = list.findIndex((x) => x.id === (destEditing === 'new' ? v.id : destEditing.id))
    if (idx >= 0) list[idx] = v
    else list.push(v)
    try {
      await saveFile('destinations', list)
      message.success('目的地已保存')
      setDestEditing(null)
    } catch (e: any) { message.error(e.message) }
  }

  const saveRegion = async () => {
    const v = await regionForm.validateFields()
    const list = [...bundle!.regions]
    const idx = list.findIndex((x) => x.id === (regionEditing === 'new' ? v.id : regionEditing.id))
    if (idx >= 0) list[idx] = v
    else list.push(v)
    try {
      await saveFile('regions', list)
      message.success('大区已保存')
      setRegionEditing(null)
    } catch (e: any) { message.error(e.message) }
  }

  return (
    <Card title='目的地与大区配置' loading={loading}>
      <ContentStatusBar />
      <Tabs
        items={[
          {
            key: 'dest',
            label: `目的地宫格（${bundle?.destinations?.length || 0}）`,
            children: (
              <>
                <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}><Space><Button type='primary' icon={<PlusOutlined />} onClick={() => setDestEditing('new')}>新增目的地</Button><Input.Search allowClear value={destSearch} onChange={(event) => setDestSearch(event.target.value)} placeholder='搜索名称或 ID' style={{ width: 260 }} /></Space><Button danger disabled={!destSelected.length} onClick={async () => { await saveFile('destinations', (bundle?.destinations || []).filter((item) => !destSelected.includes(item.id))); setDestSelected([]); message.success('已批量移除') }}>批量移除（{destSelected.length}）</Button></Space>
                <Table
                  rowKey='id'
                  size='middle'
                  rowSelection={{ selectedRowKeys: destSelected, onChange: setDestSelected }}
                  dataSource={visibleDestinations}
                  pagination={{ pageSize: 15 }}
                  columns={[
                    { title: '封面', width: 70, render: (_, d) => <ContentImage imageKey={d.cover} size={44} /> },
                    { title: 'ID', dataIndex: 'id', width: 160 },
                    { title: '名称', dataIndex: 'name', render: (v) => <b>{v}</b> },
                    { title: '所属大区', dataIndex: 'region_id', render: (id) => bundle?.regions.find((r) => r.id === id)?.name || id },
                    { title: '类型', dataIndex: 'type', width: 90, render: (t) => (({ country: '国家', city: '城市', theme: '主题' } as Record<string, string>)[t] || t) },
                    { title: '热门', dataIndex: 'hot', width: 80, render: (h) => h ? <Tag color='green'>热门</Tag> : '-' },
                    {
                      title: '操作', width: 140,
                      render: (_, d) => (
                        <Space>
                          <Button size='small' type='link' icon={<EditOutlined />} onClick={() => setDestEditing(d)}>编辑</Button>
                          <Button size='small' type='link' danger icon={<DeleteOutlined />} onClick={() => Modal.confirm({
                            title: `删除目的地「${d.name}」？`,
                            onOk: async () => { await saveFile('destinations', bundle!.destinations.filter((x) => x.id !== d.id)); message.success('已删除') }
                          })}>删除</Button>
                        </Space>
                      )
                    }
                  ]}
                />
              </>
            )
          },
          {
            key: 'region',
            label: `大区分组（${bundle?.regions?.length || 0}）`,
            children: (
              <>
                <Button type='primary' icon={<PlusOutlined />} style={{ marginBottom: 16 }} onClick={() => setRegionEditing('new')}>新增大区</Button>
                <Table
                  rowKey='id'
                  dataSource={bundle?.regions || []}
                  pagination={false}
                  columns={[
                    { title: 'ID', dataIndex: 'id' },
                    { title: '名称', dataIndex: 'name', render: (v) => <b>{v}</b> },
                    { title: '排序', dataIndex: 'sort', width: 100 },
                    {
                      title: '操作', width: 140,
                      render: (_, r) => (
                        <Space>
                          <Button size='small' type='link' icon={<EditOutlined />} onClick={() => setRegionEditing(r)}>编辑</Button>
                          <Button size='small' type='link' danger icon={<DeleteOutlined />} onClick={() => Modal.confirm({
                            title: `删除大区「${r.name}」？请先移走其下目的地`,
                            onOk: async () => { await saveFile('regions', bundle!.regions.filter((x) => x.id !== r.id)); message.success('已删除') }
                          })}>删除</Button>
                        </Space>
                      )
                    }
                  ]}
                />
              </>
            )
          }
        ]}
      />

      <Modal title={destEditing === 'new' ? '新增目的地' : '编辑目的地'} open={!!destEditing} onOk={saveDest} onCancel={() => setDestEditing(null)} destroyOnClose>
        <Form form={destForm} layout='vertical'>
          <Form.Item name='id' label='ID（唯一标识）' rules={[{ required: true }]}><Input disabled={destEditing !== 'new'} /></Form.Item>
          <Form.Item name='name' label='名称' rules={[{ required: true }]}><Input /></Form.Item>
          <ImageKeyField name='cover' label='封面图键' />
          <Form.Item name='region_id' label='所属大区' rules={[{ required: true }]}>
            <Select options={(bundle?.regions || []).map((r) => ({ value: r.id, label: `${r.name}（${r.id}）` }))} />
          </Form.Item>
          <Form.Item name='type' label='类型' rules={[{ required: true }]}>
            <Select options={[{ value: 'country', label: '国家' }, { value: 'city', label: '城市' }, { value: 'theme', label: '主题' }]} />
          </Form.Item>
          <Form.Item name='hot' label='热门（显示在目的地页顶部）' valuePropName='checked'><Switch /></Form.Item>
        </Form>
      </Modal>

      <Modal title={regionEditing === 'new' ? '新增大区' : '编辑大区'} open={!!regionEditing} onOk={saveRegion} onCancel={() => setRegionEditing(null)} destroyOnClose>
        <Form form={regionForm} layout='vertical'>
          <Form.Item name='id' label='ID' rules={[{ required: true }]}><Input disabled={regionEditing !== 'new'} /></Form.Item>
          <Form.Item name='name' label='名称' rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name='sort' label='排序' rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
