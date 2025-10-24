import { Badge, Card, Col, Row, Typography, Select, Table, Tag, Space, Progress, Button, Modal, Input, message } from 'antd'
import React from 'react'
import CloudEdgeGraph from '../components/CloudEdgeGraph'
import { useNodes } from '../context/NodeContext'
import { getText } from '../api/client'
import LayeredDataPane from './components/LayeredDataPane'
import { BarChartOutlined, ClusterOutlined, DatabaseOutlined, InteractionOutlined, PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useI18n } from '../context/LangContext'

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
  const [active, setActive] = React.useState<'arch' | 'query' | 'hier'>('arch')
  const { t } = useI18n()
  const navItems = React.useMemo(() => ([
    {
      key: 'arch' as const,
      title: t('云边协同架构', 'Cloud-Edge Architecture'),
      description: t('总览云边集群拓扑与节点运行状态', 'Overview of topology and node health'),
      icon: <ClusterOutlined />, 
    },
    {
      key: 'query' as const,
      title: t('协同查询', 'Collaborative Query'),
      description: t('监控跨域 SQL 执行进度与节点响应', 'Monitor cross-domain SQL progress & responses'),
      icon: <InteractionOutlined />,
    },
    {
      key: 'hier' as const,
      title: t('分层数据管理', 'Hierarchical Data Management'),
      description: t('配置冷热数据迁移策略并查看热点分析', 'Configure hot/cold data migration and hotspot insights'),
      icon: <DatabaseOutlined />, 
    },
  ]), [t])
  const { nodes, statuses, clusters } = useNodes()
  const edges = React.useMemo(() => nodes.filter(n => n.type === 'edge'), [nodes])
  const clouds = React.useMemo(() => nodes.filter(n => n.type === 'cloud'), [nodes])
  const [edgeId, setEdgeId] = React.useState<string | null>(edges[0]?.id || null)
  const [cloudId, setCloudId] = React.useState<string | null>(clouds[0]?.id || null)

  React.useEffect(() => {
    setEdgeId(prev => (prev && edges.some(e => e.id === prev)) ? prev : edges[0]?.id || null)
  }, [edges])
  React.useEffect(() => {
    setCloudId(prev => (prev && clouds.some(c => c.id === prev)) ? prev : clouds[0]?.id || null)
  }, [clouds])

  const cloudClusters = React.useMemo(
    () => clusters.filter(c => (c.type || '').toLowerCase() === 'cloud'),
    [clusters],
  )
  const edgeClusters = React.useMemo(
    () => clusters.filter(c => (c.type || '').toLowerCase() === 'edge'),
    [clusters],
  )
  const totalClusters = clusters.length
  const totalNodes = nodes.length
  const onlineNodes = React.useMemo(
    () => nodes.filter(n => statuses[n.id]).length,
    [nodes, statuses],
  )
  const onlinePercent = totalNodes ? Math.round((onlineNodes / totalNodes) * 100) : 0
  const totalCloudNodes = React.useMemo(
    () => cloudClusters.reduce((sum, cluster) => sum + cluster.nodes.length, 0),
    [cloudClusters],
  )
  const totalEdgeNodes = React.useMemo(
    () => edgeClusters.reduce((sum, cluster) => sum + cluster.nodes.length, 0),
    [edgeClusters],
  )

  const [edgeMap, setEdgeMap] = React.useState<Record<string, ColRecord>>({})
  const [cloudMap, setCloudMap] = React.useState<Record<string, ColRecord>>({})
  const [running, setRunning] = React.useState(false)
  const [intervalMs, setIntervalMs] = React.useState<number>(100)
  const [sqlOpen, setSqlOpen] = React.useState(false)
  const [sqlText, setSqlText] = React.useState<string>('select * from root.ln.wf01.wt01')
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

  const columns = React.useMemo(() => ([
    { title: t('协同查询ID', 'Co-query ID'), dataIndex: 'id', key: 'id', width: 280 },
    { title: t('边节点', 'Edge node'), key: 'edge', render: (_:any, row:any) => <SideCell rec={row.edge} sideLabel={t('边', 'Edge')} /> },
    { title: t('云节点', 'Cloud node'), key: 'cloud', render: (_:any, row:any) => <SideCell rec={row.cloud} sideLabel={t('云', 'Cloud')} /> },
  ]), [t])

  function SideCell({ rec, sideLabel }: { rec: ColRecord | null; sideLabel: string }) {
    if (!rec) return <Typography.Text type="secondary">{t('未进行过查询', 'No query yet')}</Typography.Text>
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
  const avgCloudNodes = cloudClusters.length ? totalCloudNodes / cloudClusters.length : 0
  const avgEdgeNodes = edgeClusters.length ? totalEdgeNodes / edgeClusters.length : 0
  const activeNav = navItems.find(item => item.key === active)

  const renderArchitecture = () => (
    <div className="coexec-panel coexec-panel--graph">
      <CloudEdgeGraph />
    </div>
  )

  const renderQuery = () => (
    <>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div className="coexec-panel">
          <div className="coexec-panel__section">
            <Typography.Title level={5} style={{ marginBottom: 0 }}>{t('节点选择', 'Node selection')}</Typography.Title>
            <Typography.Text className="coexec-panel__hint">
              {t('选择参与协同查询的边/云节点，并配置轮询频率。', 'Choose edge/cloud nodes for the co-query and configure polling interval.')}
            </Typography.Text>
          </div>
          <Row gutter={[16, 16]}>
            <Col span={12}>
              <span className="coexec-panel__label">{t('边节点', 'Edge node')}</span>
              <Select
                style={{ width: '100%' }}
                placeholder={t('选择边节点', 'Select edge node')}
                value={edgeId || undefined}
                onChange={(v) => setEdgeId(v ?? null)}
                options={edges.map(n => ({ value: n.id, label: n.name || `${n.host}:${n.port}` }))}
                allowClear
              />
            </Col>
            <Col span={12}>
              <span className="coexec-panel__label">{t('云节点', 'Cloud node')}</span>
              <Select
                style={{ width: '100%' }}
                placeholder={t('选择云节点', 'Select cloud node')}
                value={cloudId || undefined}
                onChange={(v) => setCloudId(v ?? null)}
                options={clouds.map(n => ({ value: n.id, label: n.name || `${n.host}:${n.port}` }))}
                allowClear
              />
            </Col>
          </Row>
          <Row gutter={[16, 16]}>
            <Col span={12}>
              <span className="coexec-panel__label">{t('轮询间隔', 'Polling interval')}</span>
              <Select
                style={{ width: '100%' }}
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
            <Col span={12} style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <Space size="middle" wrap>
                <Button type="primary" disabled={!edgeId || sqlRunning} onClick={() => setSqlOpen(true)}>
                  {sqlRunning ? t('执行中', 'Executing...') : t('向边发送 SQL', 'Send SQL to edge')}
                </Button>
              </Space>
            </Col>
          </Row>
        </div>
        <div className="coexec-panel">
          <div className="coexec-panel__header">
            <div>
              <Typography.Title level={5} style={{ marginBottom: 0 }}>{t('协同执行进度', 'Co-execution progress')}</Typography.Title>
              <Typography.Text className="coexec-panel__hint">
                {t('查看最近协同查询阶段与完成度。', 'Review recent co-query stages and overall completion.')}
              </Typography.Text>
            </div>
            <Badge status={running ? 'processing' : 'default'} text={running ? t('监控中（{ms}ms）', 'Monitoring ({ms}ms)').replace('{ms}', String(intervalMs)) : t('等待启动', 'Waiting to start')} />
          </div>
          <Table
            className="coexec-table"
            size="small"
            columns={columns as any}
            dataSource={data}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            locale={{ emptyText: (edgeId || cloudId) ? t('当前无协同查询数据', 'No co-query data yet') : t('请选择左右两侧的节点', 'Select nodes on both sides first') }}
          />
        </div>
      </Space>
      <Modal
        open={sqlOpen}
        title={t('向边节点发送 SQL', 'Send SQL to edge node')}
        onCancel={() => setSqlOpen(false)}
        okButtonProps={{ disabled: !sqlText?.trim(), loading: sqlRunning }}
        okText={sqlRunning ? t('执行中', 'Executing...') : t('执行', 'Run')}
        onOk={async () => {
          if (!edgeId) return
          const edge = edges.find(n => n.id === edgeId)
          if (!edge) { message.error(t('请选择边节点', 'Please select an edge node')); return }
          setSqlOpen(false)
          setSqlRunning(true)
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
            message.success(t('SQL 执行成功，行数：{count}', 'SQL executed successfully, rows: {count}').replace('{count}', String(j.rowCount ?? (j.rows?.length || 0))))
          } catch (e: any) {
            message.error(e?.message || t('执行失败', 'Execution failed'))
          } finally {
            if (backup != null) localStorage.setItem('ced-client-config', backup)
            else localStorage.removeItem('ced-client-config')
            setSqlRunning(false)
          }
        }}
      >
        <Typography.Paragraph type="secondary">
          {t('目标：当前选择的边节点（左侧）。支持查询 / 写入语句。', 'Target: currently selected edge node (left). Supports query/write statements.')}
        </Typography.Paragraph>
        <Input.TextArea
          rows={6}
          value={sqlText}
          onChange={e => setSqlText(e.target.value)}
          placeholder={t('例如：select * from root.ln.wf01.wt01', 'e.g. select * from root.ln.wf01.wt01')}
        />
      </Modal>
    </>
  )

  const renderHierarchy = () => (
    <div className="coexec-panel coexec-panel--hier">
      <LayeredDataPane />
    </div>
  )

  const renderContent = () => {
    if (active === 'arch') return renderArchitecture()
    if (active === 'query') return renderQuery()
    return renderHierarchy()
  }

  return (
    <div className="coexec-page">
      <Row gutter={20}>
        <Col span={6}>
          <Card className="coexec-nav-card" bodyStyle={{ padding: 0 }}>
            <div className="coexec-nav-list">
              {navItems.map(item => (
                <button
                  key={item.key}
                  type="button"
                  className={`coexec-nav-item ${active === item.key ? 'coexec-nav-item--active' : ''}`}
                  onClick={() => setActive(item.key)}
                >
                  <span className="coexec-nav-item__icon">{item.icon}</span>
                  <span className="coexec-nav-item__text">
                    <span>{item.title}</span>
                    <span>{item.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </Card>
        </Col>
        <Col span={18}>
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            {active === 'arch' && (
              <Card className="coexec-overview-card">
                <div className="coexec-overview-grid">
                  <div className="coexec-kpi">
                    <span className="coexec-kpi__label">{t('集群总数', 'Clusters')}</span>
                    <span className="coexec-kpi__value">{totalClusters}</span>
                    <span className="coexec-kpi__hint">{t('云 {cloud} · 边 {edge}', 'Cloud {cloud} · Edge {edge}').replace('{cloud}', String(cloudClusters.length)).replace('{edge}', String(edgeClusters.length))}</span>
                  </div>
                  <div className="coexec-kpi">
                    <span className="coexec-kpi__label">{t('云集群节点', 'Cloud cluster nodes')}</span>
                    <span className="coexec-kpi__value">{totalCloudNodes}</span>
                    <span className="coexec-kpi__hint">{t('平均 {count} 个/集群', 'Avg {count} per cluster').replace('{count}', avgCloudNodes.toFixed(1))}</span>
                  </div>
                  <div className="coexec-kpi">
                    <span className="coexec-kpi__label">{t('边集群节点', 'Edge cluster nodes')}</span>
                    <span className="coexec-kpi__value">{totalEdgeNodes}</span>
                    <span className="coexec-kpi__hint">{t('平均 {count} 个/集群', 'Avg {count} per cluster').replace('{count}', avgEdgeNodes.toFixed(1))}</span>
                  </div>
                  <div className="coexec-kpi">
                    <span className="coexec-kpi__label">{t('节点在线率', 'Node uptime')}</span>
                    <span className="coexec-kpi__value">{onlinePercent}%</span>
                    <Progress percent={onlinePercent} showInfo={false} strokeColor="#52c41a" size="small" />
                    <span className="coexec-kpi__hint">{t('在线 {online}/{total}', 'Online {online}/{total}').replace('{online}', String(onlineNodes)).replace('{total}', String(totalNodes || 0))}</span>
                  </div>
                </div>
              </Card>
            )}
            <Card className="coexec-content-card" bodyStyle={{ padding: 28 }}>
              <Space direction="vertical" size="large" style={{ width: '100%' }}>
                <div className="coexec-panel__header">
                  <div>
                    <Typography.Title level={4} style={{ marginBottom: 4 }}>
                      {navItems.find(item => item.key === active)?.title}
                    </Typography.Title>
                    <Typography.Text className="coexec-panel__hint">
                      {navItems.find(item => item.key === active)?.description}
                    </Typography.Text>
                  </div>
                </div>
                {renderContent()}
              </Space>
            </Card>
          </Space>
        </Col>
      </Row>
    </div>
  )
}
