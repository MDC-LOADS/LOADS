import { Badge, Card, Col, List, Row, Typography, Select, Table, Tag, Space, Progress, Button, Modal, Input, message } from 'antd'
import React from 'react'
import CloudEdgeGraph from '../components/CloudEdgeGraph'
import { useNodes } from '../context/NodeContext'
import { getText } from '../api/client'

type ColState = 'CLOSED' | 'PRE_COL_QUERY' | 'COL_QUERY' | 'PRE_CLOSED' | 'COL_CLOSED'
type Side = 'edge' | 'cloud'

type ColRecord = {
  id: string
  side: Side
  state: string
  value: number
  ts: number
  prevState?: string
}

function parsePromDetailed(text: string) {
  type Item = { name: string; labels: Record<string, string>; value: number }
  const items: Item[] = []
  const lines = text.split('\n')
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue
    const i = line.lastIndexOf(' ')
    if (i <= 0) continue
    const namePart = line.slice(0, i)
    const valStr = line.slice(i + 1)
    const value = parseFloat(valStr)
    if (isNaN(value)) continue
    const braceL = namePart.indexOf('{')
    if (braceL < 0) {
      const name = namePart
      items.push({ name, labels: {}, value })
    } else {
      const name = namePart.slice(0, braceL)
      const labelStr = namePart.slice(braceL + 1, namePart.lastIndexOf('}'))
      const labels: Record<string, string> = {}
      for (const kv of labelStr.split(',')) {
        const eq = kv.indexOf('=')
        if (eq > 0) {
          const k = kv.slice(0, eq).trim()
          let v = kv.slice(eq + 1).trim()
          if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1)
          labels[k] = v
        }
      }
      items.push({ name, labels, value })
    }
  }
  return items
}

// 阶段序列：起始 CLOSED -> 预协同 -> 协同中 -> 预关闭 -> 完成 COL_CLOSED
const STATE_STEPS = ['CLOSED','PRE_COL_QUERY','COL_QUERY','PRE_CLOSED','COL_CLOSED']
function stateToStep(s: string) {
  const i = STATE_STEPS.indexOf(s)
  return i >= 0 ? i : 0
}
function stateColor(s: string) {
  switch (s) {
    case 'COL_QUERY': return 'processing'
    case 'PRE_COL_QUERY': return 'warning'
    case 'PRE_CLOSED': return 'default'
    case 'COL_CLOSED': return 'success'
    case 'CLOSED': return 'default'
    default: return 'default'
  }
}

export default function CoExecutionPage() {
  const [active, setActive] = React.useState<'arch'|'query'>('arch')
  const items = [
    { key: 'arch', label: '云边端架构' },
    { key: 'query', label: '协同查询' },
  ]
  const { nodes } = useNodes()
  const edges = nodes.filter(n => n.type === 'edge')
  const clouds = nodes.filter(n => n.type === 'cloud')
  const [edgeId, setEdgeId] = React.useState<string | null>(edges[0]?.id || null)
  const [cloudId, setCloudId] = React.useState<string | null>(clouds[0]?.id || null)

  const [edgeMap, setEdgeMap] = React.useState<Record<string, ColRecord>>({})
  const [cloudMap, setCloudMap] = React.useState<Record<string, ColRecord>>({})
  const [running, setRunning] = React.useState(false)
  const [intervalMs, setIntervalMs] = React.useState<number>(100)
  const [sqlOpen, setSqlOpen] = React.useState(false)
  const [sqlText, setSqlText] = React.useState<string>('select * from root.ln.wf01.wt01')
  const [sqlLoading, setSqlLoading] = React.useState(false)
  const [sqlRunning, setSqlRunning] = React.useState(false)

  const poll = React.useCallback(async (side: Side, nodeId: string) => {
    try {
      const txt = await getText(`/api/metrics?q=col_query_state,col_query_state_value&nodeId=${encodeURIComponent(nodeId)}`)
      const items = parsePromDetailed(txt)
      const now = Date.now()
      const states = items.filter(it => it.name === 'col_query_state' && it.value > 0)
      const values = items.filter(it => it.name === 'col_query_state_value')
      const valMap: Record<string, number> = {}
      for (const v of values) { const id = v.labels.name || ''; if (id) valMap[id] = v.value }
      const recs: Record<string, ColRecord> = {}
      for (const s of states) {
        const id = s.labels.name || ''
        if (!id) continue
        recs[id] = { id, side, state: s.labels.status || 'CLOSED', value: valMap[id] || 0, ts: now }
      }
      if (side === 'edge') {
        setEdgeMap(prev => {
          const merged: Record<string, ColRecord> = { ...prev }
          for (const id of Object.keys(recs)) {
            merged[id] = { ...recs[id], prevState: prev[id]?.state }
          }
          return merged
        })
      } else {
        setCloudMap(prev => {
          const merged: Record<string, ColRecord> = { ...prev }
          for (const id of Object.keys(recs)) {
            merged[id] = { ...recs[id], prevState: prev[id]?.state }
          }
          return merged
        })
      }
    } catch {
      // ignore errors to keep polling
    }
  }, [])

  React.useEffect(() => {
    if (active !== 'query') return
    if (!edgeId && !cloudId) return
    setRunning(true)
    let stop = false
    const tick = async () => {
      if (stop) return
      const tasks: Promise<any>[] = []
      if (edgeId) tasks.push(poll('edge', edgeId))
      if (cloudId) tasks.push(poll('cloud', cloudId))
      await Promise.allSettled(tasks)
      setTimeout(tick, intervalMs)
    }
    tick()
    return () => { stop = true; setRunning(false) }
  }, [active, edgeId, cloudId, poll, intervalMs])

  const data = React.useMemo(() => {
    const ids = new Set<string>([...Object.keys(edgeMap), ...Object.keys(cloudMap)])
    const arr: any[] = []
    for (const id of ids) {
      const e = edgeMap[id]
      const c = cloudMap[id]
      arr.push({
        key: id,
        id,
        edge: e || null,
        cloud: c || null,
        ts: Math.max(e?.ts || 0, c?.ts || 0),
      })
    }
    arr.sort((a,b) => b.ts - a.ts)
    return arr
  }, [edgeMap, cloudMap])

  const columns = [
    { title: '协同查询ID', dataIndex: 'id', key: 'id', width: 280 },
    { title: '边节点', key: 'edge', render: (_:any, row:any) => <SideCell rec={row.edge} sideLabel="边" /> },
    { title: '云节点', key: 'cloud', render: (_:any, row:any) => <SideCell rec={row.cloud} sideLabel="云" /> },
  ]

  function SideCell({ rec, sideLabel }: { rec: ColRecord | null; sideLabel: string }) {
    if (!rec) return <Typography.Text type="secondary">未进行过查询</Typography.Text>
    // 进度：按阶段均分 0-100，并在阶段内用 value 细分
    let cur = stateToStep(rec.state)
    const segments = STATE_STEPS.length - 1 // 4 段
    const segWidth = 100 / segments
    const v = Math.max(0, Math.min(1, rec.value || 0))
    let percent = 0
    if (cur <= 0) percent = 0
    else if (cur >= segments) percent = 100
    else percent = Math.round(cur * segWidth + v * segWidth)
    const isSuccess = percent >= 100
    const isActive = rec.state === 'COL_QUERY' || rec.state === 'PRE_COL_QUERY'
    const isWindingUp = rec.state === 'PRE_CLOSED'
    const strokeColor = isSuccess
      ? { from: '#52c41a', to: '#52c41a' }
      : isWindingUp
      ? { from: '#bfbfbf', to: '#8c8c8c' }
      : { '0%': '#91caff', '100%': '#1677ff' }
    const status: any = isSuccess ? 'success' : (isActive ? 'active' : 'normal')
    return (
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space size={8}>
          <Tag color={stateColor(rec.state)}>{rec.state}</Tag>
          <Typography.Text type="secondary">{sideLabel}</Typography.Text>
        </Space>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }} title={`${rec.state} · ${percent}%`}>
          <Progress
            percent={percent}
            status={status}
            size="small"
            showInfo={false}
            strokeLinecap="round"
            strokeWidth={6}
            strokeColor={strokeColor as any}
            style={{ flex: 1 }}
          />
          <Typography.Text type="secondary" style={{ minWidth: 40, textAlign: 'right', fontSize: 12 }}>{percent}%</Typography.Text>
        </div>
        <StepBar current={cur} />
      </Space>
    )
  }
  function StepBar({ current }: { current: number }) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 3, marginTop: 2 }}>
        {STATE_STEPS.map((s, idx) => (
          <div
            key={s}
            style={{
              height: 4,
              borderRadius: 3,
              background: idx <= current ? '#1677ff' : '#eaeaea',
              transition: 'background-color .2s ease',
            }}
            title={s}
          />
        ))}
      </div>
    )
  }
  return (
    <Row gutter={16}>
      <Col span={6}>
        <Card title="协同执行">
          <List
            dataSource={items}
            renderItem={(it) => (
              <List.Item className={active === it.key ? 'bg-blue-50' : ''}>
                <a onClick={() => setActive(it.key as any)}>{it.label}</a>
              </List.Item>
            )}
          />
        </Card>
      </Col>
      <Col span={18}>
        <Card title={active === 'arch' ? '云边端架构' : '协同查询'}>
          {active === 'arch' ? (
            <CloudEdgeGraph />
          ) : (
            <div>
              <Row gutter={[12,12]} style={{ marginBottom: 12 }}>
                <Col span={12}>
                  <Typography.Text>选择边节点：</Typography.Text>
                  <Select
                    style={{ width: '100%' }}
                    placeholder="选择边节点"
                    value={edgeId || undefined}
                    onChange={(v) => setEdgeId(v ?? null)}
                    options={edges.map(n => ({ value: n.id, label: n.name || `${n.host}:${n.port}` }))}
                    allowClear
                  />
                </Col>
                <Col span={12}>
                  <Typography.Text>选择云节点：</Typography.Text>
                  <Select
                    style={{ width: '100%' }}
                    placeholder="选择云节点"
                    value={cloudId || undefined}
                    onChange={(v) => setCloudId(v ?? null)}
                    options={clouds.map(n => ({ value: n.id, label: n.name || `${n.host}:${n.port}` }))}
                    allowClear
                  />
                </Col>
              </Row>
              <Row gutter={[12,12]} style={{ marginBottom: 8 }}>
                <Col span={24}>
                  <Space>
                    <Button type="primary" disabled={!edgeId || sqlRunning} onClick={() => setSqlOpen(true)}>
                      {sqlRunning ? '执行中' : '向边发送 SQL'}
                    </Button>
                  </Space>
                </Col>
              </Row>
              <Row gutter={[12,12]} style={{ marginBottom: 12 }}>
                <Col span={12}>
                  <Typography.Text>轮询间隔：</Typography.Text>
                  <Select
                    style={{ width: 200, marginLeft: 8 }}
                    value={intervalMs}
                    onChange={(v) => setIntervalMs(v)}
                    options={[
                      { value: 10, label: '10 ms' },
                      { value: 50, label: '50 ms' },
                      { value: 100, label: '100 ms' },
                      { value: 200, label: '200 ms' },
                      { value: 500, label: '500 ms' },
                      { value: 1000, label: '1000 ms' },
                    ]}
                  />
                </Col>
              </Row>

              <Table
                size="small"
                columns={columns as any}
                dataSource={data}
                pagination={{ pageSize: 10, showSizeChanger: false }}
                locale={{ emptyText: (edgeId || cloudId) ? '当前无协同查询数据' : '请选择左右两侧的节点' }}
              />
              <div style={{ marginTop: 8 }}>
                <Badge status={running ? 'processing' : 'default'} text={running ? `监控中（${intervalMs}ms 轮询）` : '未开始'} />
              </div>
              <Modal
                open={sqlOpen}
                title="向边节点发送 SQL"
                onCancel={() => setSqlOpen(false)}
                onOk={async () => {
                  if (!edgeId) return
                  const edge = edges.find(n => n.id === edgeId)
                  if (!edge) { message.error('请选择边节点'); return }
                  // 关闭弹窗并切换按钮状态为“执行中”
                  setSqlOpen(false)
                  setSqlRunning(true)
                  setSqlLoading(false)
                  const backup = localStorage.getItem('ced-client-config')
                  try {
                    const cfg = { host: edge.host, port: edge.port, username: edge.username, password: edge.password }
                    localStorage.setItem('ced-client-config', JSON.stringify(cfg))
                    const res = await fetch('/api/query/sql', {
                      method: 'POST', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ sql: sqlText }),
                    })
                    if (!res.ok) throw new Error(await res.text())
                    const j = await res.json()
                    message.success(`SQL 执行成功，行数：${j.rowCount ?? (j.rows?.length || 0)}`)
                  } catch (e: any) {
                    message.error(e?.message || '执行失败')
                  } finally {
                    if (backup != null) localStorage.setItem('ced-client-config', backup)
                    else localStorage.removeItem('ced-client-config')
                    setSqlRunning(false)
                  }
                }}
                okButtonProps={{ disabled: !sqlText?.trim() }}
                okText="执行"
              >
                <Typography.Paragraph type="secondary">目标：当前选择的边节点（左侧）。支持查询/写入语句。</Typography.Paragraph>
                <Input.TextArea
                  rows={6}
                  value={sqlText}
                  onChange={e => setSqlText(e.target.value)}
                  placeholder="例如：select * from root.ln.wf01.wt01"
                />
              </Modal>
            </div>
          )}
        </Card>
      </Col>
    </Row>
  )
}
