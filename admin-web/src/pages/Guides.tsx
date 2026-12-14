import { useEffect, useState } from 'react'
import { Card, Table, Tag } from 'antd'
import { api } from '../api'
import { Member } from '../types'
import { ROLE_LABELS } from '../constants'

export default function Guides() {
  const [members, setMembers] = useState<Member[]>([])
  useEffect(() => {
    api<Member[]>('GET', '/api/tenant/members').then(setMembers).catch(() => {})
  }, [])
  return (
    <Card title={`本队成员（${members.length}）`}>
      <Table<Member>
        rowKey='id'
        dataSource={members}
        pagination={false}
        columns={[
          { title: '姓名', render: (_, m) => m.user.nickname },
          { title: '手机号', render: (_, m) => m.user.phone },
          { title: '角色', render: (_, m) => <Tag color='blue'>{ROLE_LABELS[m.role]}</Tag> },
          { title: '状态', render: (_, m) => <Tag color={m.status === 'active' ? 'green' : 'red'}>{m.status === 'active' ? '正常' : '停用'}</Tag> }
        ]}
      />
    </Card>
  )
}
