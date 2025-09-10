import { Button, Card, Input, Select, Space, Table, Typography, message } from 'antd'
import { useMutation } from '@tanstack/react-query'
import { postJson } from '../api/client'
import { useMemo, useState } from 'react'
import { useNodes } from '../context/NodeContext'

type SqlResp = { columns: string[]; rows: string[][]; elapsedMs: number }

export default function SqlConsole() {
  const [sql, setSql] = useState('select t1,t2,t3 from root.demo.dev1 limit 100')
  const { nodes, selectedId, setSelectedId } = useNodes()
  const query = useMutation<SqlResp, Error, void>({ mutationFn: async () => postJson('/api/query/sql', { sql }) })
  const columns = useMemo(() => (query.data?.columns || []).map((c,i) => ({ title: c, dataIndex: i })), [query.data])
  const dataSource = useMemo(() => (query.data?.rows || []).map((r,i) => ({ key: i, ...Object.fromEntries(r.map((v,idx) => [idx,v])) })), [query.data])

  return (
    <div>
      <Typography.Title level={4}>SQL 控制台</Typography.Title>
      <Card>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Space>
            <span>选择节点：</span>
            <Select style={{ minWidth: 260 }}
                    value={selectedId || undefined}
                    onChange={(id) => {
                      const n = nodes.find(x => x.id === id) || null
                      setSelectedId(id)
                      if (n) {
                        // 覆盖前端连接配置，复用请求头覆盖机制
                        const cfg = { host: n.host, port: n.port, username: n.username, password: n.password }
                        localStorage.setItem('ced-client-config', JSON.stringify(cfg))
                        message.success('已切换到选中节点')
                      }
                    }}
                    options={nodes.map(n => ({ value: n.id, label: `${n.name} (${n.host}:${n.port})` }))}
                    placeholder="请选择或先到节点信息新增节点" />
          </Space>
          <Input.TextArea rows={4} value={sql} onChange={e => setSql(e.target.value)} />
          <Space>
            <Button type="primary" onClick={() => query.mutate()}>执行</Button>
            <span>{query.data ? `耗时 ${query.data.elapsedMs} ms` : ''}</span>
          </Space>
        </Space>
      </Card>
      <Card className="mt-4">
        <Table size="small" columns={columns as any} dataSource={dataSource as any} pagination={{ pageSize: 10 }} />
      </Card>
    </div>
  )
}
