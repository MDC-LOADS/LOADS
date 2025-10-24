import { Alert, Badge, Button, Card, Col, Input, Progress, Row, Select, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd'
import React from 'react'
import { useMutation } from '@tanstack/react-query'
import { postJson } from '../api/client'
import { useNodes, NodeInfo } from '../context/NodeContext'
import ReactECharts from 'echarts-for-react'
import { useI18n } from '../context/LangContext'

type SqlResp = { columns: string[]; rows: string[][]; elapsedMs: number }

function isTimestampCandidate(value: string) {
  if (!value) return false
  const ts = Date.parse(value)
  return !Number.isNaN(ts) && ts > 0
}

function toDisplayTimestamp(value: string) {
  const ts = Date.parse(value)
  if (Number.isNaN(ts)) return value
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return value
  }
}

export default function SqlConsole() {
  const [sql, setSql] = React.useState('select t1,t2,t3 from root.demo.dev1 limit 100')
  const [autoDispatch, setAutoDispatch] = React.useState(false)
  const [chartOption, setChartOption] = React.useState<any>(null)
  const { t } = useI18n()

  const {
    clusters,
    statuses,
    nodes,
    selectedClusterId,
    selectedId,
    setSelectedClusterId,
    setSelectedId,
  } = useNodes()

  const [localClusterId, setLocalClusterId] = React.useState<string | undefined>(selectedClusterId || undefined)
  const [localNodeId, setLocalNodeId] = React.useState<string | undefined>(selectedId || undefined)

  React.useEffect(() => {
    if (selectedClusterId) setLocalClusterId(selectedClusterId)
    if (selectedId) setLocalNodeId(selectedId)
  }, [selectedClusterId, selectedId])

  React.useEffect(() => {
    if (!localClusterId && clusters.length) {
      const first = clusters[0]
      setLocalClusterId(first.id)
      setSelectedClusterId(first.id)
      const firstNode = first.nodes[0]
      if (firstNode) {
        setLocalNodeId(firstNode.id)
        setSelectedId(firstNode.id, first.id)
      }
    }
  }, [clusters, localClusterId, setSelectedClusterId, setSelectedId])

  const clusterOptions = clusters.map(c => ({ value: c.id, label: c.name || t('未命名集群', 'Unnamed cluster') }))
  const currentCluster = clusters.find(c => c.id === localClusterId) || null
  const nodeOptions = (currentCluster?.nodes || []).map(n => ({
    value: n.id,
    label: n.name || `${n.host}:${n.port}`,
  }))
  const currentNode = currentCluster?.nodes.find(n => n.id === localNodeId) || null

  const query = useMutation<SqlResp, Error, NodeInfo>({
    mutationFn: async (node) => {
      const backup = localStorage.getItem('ced-client-config')
      try {
        const cfg = { host: node.host, port: node.port, username: node.username, password: node.password }
        localStorage.setItem('ced-client-config', JSON.stringify(cfg))
        const resp = await postJson<SqlResp>('/api/query/sql', { sql })
        return resp
      } finally {
        if (backup != null) localStorage.setItem('ced-client-config', backup)
        else localStorage.removeItem('ced-client-config')
      }
    },
    onSuccess: (data) => {
    message.success(t('执行成功，耗时 {ms} ms', 'Executed successfully in {ms} ms').replace('{ms}', String(data.elapsedMs)))
      buildChart(data)
    },
    onError: (err) => message.error(err?.message || t('SQL 执行失败', 'SQL execution failed')),
  })

  const buildChart = (data: SqlResp) => {
    if (!data || !data.columns?.length || !data.rows?.length) {
      setChartOption(null)
      return
    }

    const columns = data.columns
    const rows = data.rows
    const firstColValues = rows.map(r => r[0])
    const useTimestamp = isTimestampCandidate(firstColValues[0] || '')
    const xAxisData = useTimestamp
      ? firstColValues.map(toDisplayTimestamp)
      : rows.map((_, idx) => String(idx + 1))

    const numericIndices: number[] = []
    for (let col = 0; col < columns.length; col++) {
      const hasNumeric = rows.some(row => {
        const num = Number(row[col])
        return !Number.isNaN(num)
      })
      if (hasNumeric) numericIndices.push(col)
    }

    if (!numericIndices.length) {
      setChartOption(null)
      return
    }

    const series = numericIndices.map(col => ({
      name: columns[col],
      type: 'line',
      smooth: true,
      showSymbol: false,
      data: rows.map(row => Number(row[col]) || 0),
    }))

    const option = {
      tooltip: { trigger: 'axis' },
      legend: { data: series.map(s => s.name) },
      grid: { left: 40, right: 16, top: 40, bottom: 40 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: xAxisData,
        axisLabel: { color: '#666' },
      },
      yAxis: { type: 'value', axisLabel: { color: '#666' } },
      series,
    }
    setChartOption(option)
  }

  const handleClusterChange = (id: string) => {
    setLocalClusterId(id)
    setSelectedClusterId(id)
    const cluster = clusters.find(c => c.id === id)
    const firstNode = cluster?.nodes[0]
    if (firstNode) {
      setLocalNodeId(firstNode.id)
      setSelectedId(firstNode.id, id)
    } else {
      setLocalNodeId(undefined)
      setSelectedId(null, id)
    }
  }

  const handleNodeChange = (id: string) => {
    setLocalNodeId(id)
    setSelectedId(id, localClusterId || undefined)
  }

  const executeSql = async () => {
    let targetNode: NodeInfo | undefined
    if (autoDispatch) {
      const autoNode = nodes.find(n => n.host === '127.0.0.1' && Number(n.port) === 6667)
      if (!autoNode) {
      message.error(t('自动调度未找到可用节点', 'Auto dispatch did not find an available node'))
        return
      }
      targetNode = autoNode
    } else {
      if (!currentNode) {
        message.error(t('请选择目标节点', 'Please select a target node'))
        return
      }
      targetNode = currentNode
    }

    if (!targetNode) {
      message.error(t('未找到目标节点', 'Target node not found'))
      return
    }
    await query.mutateAsync(targetNode)
  }

  const resultColumns = React.useMemo(() => (
    (query.data?.columns || []).map((c, i) => ({ title: c, dataIndex: i }))
  ), [query.data])

  const resultRows = React.useMemo(() => (
    (query.data?.rows || []).map((row, idx) => ({
      key: idx,
      ...Object.fromEntries(row.map((v, i) => [i, v])),
    }))
  ), [query.data])

  const totalClusters = clusters.length
  const totalNodes = clusters.reduce((sum, cluster) => sum + cluster.nodes.length, 0)
  const onlineNodes = React.useMemo(() => nodes.filter(n => statuses[n.id]).length, [nodes, statuses])
  const onlineRate = totalNodes ? Math.round((onlineNodes / totalNodes) * 100) : 0
  const activeNodeLabel = autoDispatch
    ? t('自动选择节点', 'Auto-selected')
    : currentNode
      ? (currentNode.name || `${currentNode.host}:${currentNode.port}`)
      : t('未选择', 'Not selected')
  const activeNodeOnline = currentNode ? statuses[currentNode.id] : false
  const sampleQueries = React.useMemo(() => ([
    { label: t('最近 10 行', 'Last 10 rows'), value: 'select * from root.demo.dev1 limit 10' },
    { label: t('计数统计', 'Count stats'), value: 'select count(*) as cnt from root.demo.dev1' },
    { label: t('监控指标', 'Monitoring metrics'), value: 'select time, t1 from root.demo.dev1 order by time desc limit 50' },
  ]), [t])

  return (
    <div className="sql-console-page">
      <Card className="sql-hero-card" bordered={false}>
        <div className="sql-hero-header">
          <div>
            <Typography.Title level={3} className="sql-hero-title">{t('SQL 控制台', 'SQL Console')}</Typography.Title>
            <Typography.Paragraph className="sql-hero-subtitle">
              {t('面向云-边-端节点的临时查询与诊断，支持自动调度与趋势分析。', 'Ad-hoc SQL console for cloud/edge/device nodes with auto scheduling and trend analytics.')}
            </Typography.Paragraph>
          </div>
          <Space size="middle">
            <Tag color={autoDispatch ? 'blue' : 'gold'}>
              {autoDispatch ? t('自动调度开启', 'Auto dispatch on') : t('手动模式', 'Manual mode')}
            </Tag>
            {query.data && <Badge status="processing" text={t('最近耗时 {ms} ms', 'Latest latency {ms} ms').replace('{ms}', String(query.data.elapsedMs))} />}
          </Space>
        </div>
        <div className="sql-hero-stats">
          <div className="sql-stat">
            <span className="sql-stat__label">{t('集群数', 'Clusters')}</span>
            <span className="sql-stat__value">{totalClusters}</span>
            <span className="sql-stat__hint">{t('云 {cloud} · 边 {edge}', 'Cloud {cloud} · Edge {edge}').replace('{cloud}', String(clusters.filter(c => (c.type || '').toLowerCase() === 'cloud').length)).replace('{edge}', String(clusters.filter(c => (c.type || '').toLowerCase() === 'edge').length))}</span>
          </div>
          <div className="sql-stat">
            <span className="sql-stat__label">{t('节点数', 'Nodes')}</span>
            <span className="sql-stat__value">{totalNodes}</span>
            <span className="sql-stat__hint">{t('在线 {count} 个', '{count} online').replace('{count}', String(onlineNodes))}</span>
            <Progress percent={onlineRate} size="small" showInfo={false} strokeColor="#52c41a" />
          </div>
          <div className="sql-stat">
            <span className="sql-stat__label">{t('目标节点', 'Target node')}</span>
            <span className="sql-stat__value">{activeNodeLabel}</span>
            {!autoDispatch && currentNode && (
              <Tag color={activeNodeOnline ? 'green' : 'default'}>
                {activeNodeOnline ? t('在线', 'Online') : t('离线', 'Offline')}
              </Tag>
            )}
          </div>
          <div className="sql-stat">
            <span className="sql-stat__label">{t('最近执行', 'Last execution')}</span>
            <span className="sql-stat__value">{query.data ? t('{count} 行', '{count} rows').replace('{count}', String(query.data.rows?.length ?? 0)) : '--'}</span>
            <span className="sql-stat__hint">{t('耗时 {ms} ms', '{ms} ms elapsed').replace('{ms}', query.data ? String(query.data.elapsedMs) : '--')}</span>
          </div>
        </div>
      </Card>

      <Row gutter={20}>
        <Col span={24} xl={14}>
          <Card className="sql-editor-card" bordered={false}>
            <div className="sql-editor-toolbar">
              <Space size="middle" wrap>
                <span className="sql-toolbar-label">{t('自动调度', 'Auto dispatch')}</span>
                <Switch checked={autoDispatch} onChange={setAutoDispatch} />
                <Typography.Text type="secondary">
                  {autoDispatch ? t('系统将自动调度节点执行 SQL', 'System automatically chooses node to run SQL') : t('手动选择目标集群与节点', 'Select cluster and node manually')}
                </Typography.Text>
              </Space>
              <Space size="small" wrap>
                <Typography.Text type="secondary">{t('快速示例：', 'Quick samples:')}</Typography.Text>
                {sampleQueries.map(sample => (
                  <Button
                    key={sample.label}
                    size="small"
                    type="text"
                    className="sql-sample-btn"
                    onClick={() => setSql(sample.value)}
                  >
                    {sample.label}
                  </Button>
                ))}
              </Space>
            </div>

            {!autoDispatch && (
              <div className="sql-target-selectors">
                <div className="sql-selector">
                  <span className="sql-selector__label">{t('集群', 'Cluster')}</span>
                  <Select
                    style={{ width: '100%' }}
                    value={localClusterId}
                    options={clusterOptions}
                    onChange={handleClusterChange}
                    placeholder={t('请选择集群', 'Choose a cluster')}
                    allowClear
                  />
                </div>
                <div className="sql-selector">
                  <span className="sql-selector__label">{t('节点', 'Node')}</span>
                  <Select
                    style={{ width: '100%' }}
                    value={localNodeId}
                    options={nodeOptions}
                    onChange={handleNodeChange}
                    placeholder={t('请选择节点', 'Choose a node')}
                    disabled={!currentCluster}
                    allowClear
                  />
                </div>
                {currentNode && (
                  <div className="sql-target-status">
                    <Tag color={statuses[currentNode.id] ? 'green' : 'default'}>
                      {statuses[currentNode.id] ? t('节点在线', 'Node online') : t('节点离线', 'Node offline')}
                    </Tag>
                    <Typography.Text type="secondary">
                      {currentNode.host}:{currentNode.port}
                    </Typography.Text>
                  </div>
                )}
              </div>
            )}

            <div className="sql-editor-area">
              <Input.TextArea
                rows={8}
                value={sql}
                onChange={e => setSql(e.target.value)}
                className="sql-editor-textarea"
                placeholder={t('在此输入 SQL，例如：SELECT * FROM root.db.device LIMIT 100', 'Type SQL here, e.g. SELECT * FROM root.db.device LIMIT 100')}
              />
            </div>

            <Space size="middle" wrap>
              <Button
                type="primary"
                size="large"
                className="sql-run-button"
                loading={query.isLoading}
                onClick={executeSql}
              >
                {query.isLoading ? t('执行中...', 'Executing...') : t('执行 SQL', 'Run SQL')}
              </Button>
              <Button onClick={() => setSql('')}>{t('清空', 'Clear')}</Button>
              <Tooltip title={t('复制当前 SQL', 'Copy current SQL')}>
                <Button onClick={() => navigator.clipboard.writeText(sql)}>{t('复制', 'Copy')}</Button>
              </Tooltip>
            </Space>
          </Card>
        </Col>
        <Col span={24} xl={10}>
          <Card className="sql-chart-card" bordered={false} title={t('趋势图', 'Trend chart')}>
            {chartOption ? (
              <ReactECharts option={chartOption} notMerge style={{ height: 280 }} />
            ) : (
              <div className="sql-chart-placeholder">
                <Typography.Text type="secondary">{t('当结果包含时间与数值列时，将自动绘制折线图。', 'If results contain time & numeric columns, a line chart will render automatically.')}</Typography.Text>
                <Typography.Text type="secondary">{t('可使用示例查询快速体验。', 'Try the sample queries above to see it in action.')}</Typography.Text>
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Card className="sql-table-card" bordered={false} title={t('结果数据', 'Result data')}>
        <Table
          className="sql-result-table"
          size="small"
          columns={resultColumns as any}
          dataSource={resultRows as any}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          locale={{ emptyText: query.isLoading ? t('执行中...', 'Executing...') : t('暂无数据', 'No data') }}
          scroll={{ x: true }}
        />
      </Card>
    </div>
  )
}
