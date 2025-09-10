import { Card, Col, List, Row, Typography, Input, Space, Button, Table } from 'antd'
import NodeSidebar from '../components/NodeSidebar'
import { useNodes } from '../context/NodeContext'
import DataExplorer from '../components/DataExplorer'
import React from 'react'
import { postJson } from '../api/client'

export default function NodeInfoPage() {
  const { nodes, selectedId } = useNodes()
  const current = nodes.find(n => n.id === selectedId) || null
  const [sub, setSub] = React.useState<'data'|'sql'|'conf'|null>(null)

  const onSelect = (n: any) => {
    // 切换当前节点时，默认进入“数据管理”，并同步覆盖连接配置到本地，确保 SQL/数据管理接口按节点执行
    setSub('data')
    try { localStorage.setItem('ced-client-config', JSON.stringify({ host: n.host, port: n.port, username: n.username, password: n.password })) } catch {}
  }

  React.useEffect(() => {
    if (current && sub === 'sql') {
      try { localStorage.setItem('ced-client-config', JSON.stringify({ host: current.host, port: current.port, username: current.username, password: current.password })) } catch {}
    }
  }, [current, sub])

  const nodeLabel = current ? `${current.name} (${current.host}:${current.port})` : undefined

  return (
    <Row gutter={16}>
      <Col span={6}><Card><NodeSidebar onSelect={onSelect} onSubSelect={(k)=>setSub(k)} /></Card></Col>
      <Col span={18}>
        {!current ? (
          <Card><Typography.Text type="secondary">请选择或新增节点</Typography.Text></Card>
        ) : (
          <>
            <Card style={{ marginBottom: 12 }}>
              <List grid={{ gutter: 8, column: 3 }} dataSource={[
                { key: 'data', label: '数据管理' },
                { key: 'sql', label: 'SQL 操作' },
                { key: 'conf', label: '节点配置' },
              ] as any}
                renderItem={(it: any) => (
                  <List.Item>
                    <Button type={sub===it.key? 'primary':'default'} block onClick={() => setSub(it.key)}>{it.label}</Button>
                  </List.Item>
                )}
              />
            </Card>

            {sub === 'data' && <Card><DataExplorer key={current.id} nodeLabel={nodeLabel} /></Card>}
            {sub === 'sql' && <NodeSqlCard nodeLabel={nodeLabel} />}
            {sub === 'conf' && (
              <Card title="节点配置">
                <Typography.Paragraph>IP: {current.host}</Typography.Paragraph>
                <Typography.Paragraph>Port: {current.port}</Typography.Paragraph>
                <Typography.Paragraph>CLI: {current.username}</Typography.Paragraph>
              </Card>
            )}
          </>
        )}
      </Col>
    </Row>
  )
}

function NodeSqlCard({ nodeLabel }: { nodeLabel?: string }) {
  const [sql, setSql] = React.useState('show databases')
  const [result, setResult] = React.useState<{ columns: string[]; rows: string[][] } | null>(null)

  return (
    <Card title={nodeLabel ? `SQL 操作（${nodeLabel}）` : 'SQL 操作'}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Input.TextArea rows={3} value={sql} onChange={e => setSql(e.target.value)} />
        <Button type="primary" onClick={async () => {
          const r = await postJson('/api/query/sql', { sql })
          setResult(r)
        }}>执行</Button>
        <div>
          {result ? (
            <Table size="small" pagination={{ pageSize: 10 }}
                   columns={result.columns.map((c,i) => ({ title: c, dataIndex: i })) as any}
                   dataSource={result.rows.map((r,i) => ({ key: i, ...Object.fromEntries(r.map((v,idx)=>[idx,v])) })) as any}
            />
          ) : <Typography.Text type="secondary">无结果</Typography.Text>}
        </div>
      </Space>
    </Card>
  )
}
