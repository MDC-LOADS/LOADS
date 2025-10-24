import React from 'react'
import { Badge, Button, Card, Col, Progress, Row, Space, Tabs, Tag, Typography } from 'antd'
import { BarChartOutlined, PlusOutlined } from '@ant-design/icons'
import NodeSidebar from '../components/NodeSidebar'
import { useNodes } from '../context/NodeContext'
import MonitorFlowPane from './components/MonitorFlowPane'
import ResourceLoadPane, { ResourceQuickSummary } from './components/ResourceLoadPane'
import { Link } from 'react-router-dom'
import { useI18n } from '../context/LangContext'

export default function ResourceMonitorPage() {
  const { nodes, selectedId, statuses, clusters } = useNodes()
  const { t } = useI18n()
  const current = nodes.find(n => n.id === selectedId) || null
  const [sub, setSub] = React.useState<'flow' | 'load'>('load')
  const [quickSummary, setQuickSummary] = React.useState<ResourceQuickSummary | null>(null)

  const clusterNameMap = React.useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of clusters) map[c.id] = c.name || t('未命名集群', 'Unnamed cluster')
    return map
  }, [clusters, t])

  const typeMeta = React.useMemo(() => {
    if (!current) return { label: t('未知类型', 'Unknown type'), tagColor: 'default', tone: '#1677ff' }
    if (current.type === 'edge') return { label: t('边缘节点', 'Edge node'), tagColor: 'volcano', tone: '#fa8c16' }
    return { label: t('云端节点', 'Cloud node'), tagColor: 'geekblue', tone: '#1677ff' }
  }, [current, t])

  const isOnline = current ? !!statuses[current.id] : false

  const pickGaugeColor = (value: number) => {
    if (value >= 80) return '#ff4d4f'
    if (value >= 60) return '#faad14'
    return '#52c41a'
  }

  const formatPercent = (value?: number) => (value ?? null) !== null && value !== undefined
    ? `${value.toFixed(1)}%`
    : '--'

  const formatThroughput = (value?: number) => {
    const v = value ?? 0
    if (v <= 0) return '0 B/s'
    const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
    let idx = 0
    let num = v
    while (num >= 1024 && idx < units.length - 1) {
      num /= 1024
      idx += 1
    }
    return `${num.toFixed(num >= 10 ? 0 : 1)} ${units[idx]}`
  }

  const metricsBadgeStatus = quickSummary?.metricsOk === undefined || quickSummary?.metricsOk === null
    ? 'default'
    : quickSummary.metricsOk
      ? 'success'
      : 'error'
  const metricsBadgeText = quickSummary?.metricsOk === undefined || quickSummary?.metricsOk === null
    ? t('监控状态未知', 'Monitoring status unknown')
    : quickSummary.metricsOk
      ? t('监控连通', 'Monitoring connected')
      : t('监控异常', 'Monitoring error')

  return (
    <div className="resource-monitor-page">
      <Row gutter={20}>
        <Col span={6}>
          <Card className="node-sidebar-card" bodyStyle={{ padding: 16 }}>
            <NodeSidebar />
          </Card>
        </Col>
        <Col span={18}>
          {!current ? (
            <Card className="node-empty-hero">
              <div className="node-empty-icon">
                <BarChartOutlined />
              </div>
              <Typography.Title level={4}>{t('选择节点以查看资源监控', 'Select a node to view metrics')}</Typography.Title>
              <Typography.Paragraph type="secondary">
                {t('从左侧列表选择或新增节点，即可洞察 CPU、内存、网络与写入负载，并联动监测数据流。', 'Pick or add a node from the left to view CPU, memory, network, and throughput metrics alongside flow monitoring.')}
              </Typography.Paragraph>
              <ul>
                <li>{t('实时刷新关键资源指标与趋势图', 'Realtime refresh of key metrics & trends')}</li>
                <li>{t('按需配置展示卡片，聚焦重点模块', 'Customize cards to focus on what matters')}</li>
                <li>{t('快速跳转至节点信息完成配置校验', 'Jump to node info for configuration checks')}</li>
              </ul>
              <div className="node-empty-actions">
                <Link to="/nodes">
                  <Button type="primary">{t('前往节点列表', 'Go to node list')}</Button>
                </Link>
                <Link to="/nodes">
                  <Button icon={<PlusOutlined />}>{t('新增节点', 'Add node')}</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              <Card className="resource-summary-card">
                <div className="resource-summary-header">
                  <div>
                    <Typography.Title level={4} className="resource-summary-title">
                      {current.name || `${current.host}:${current.port}`}
                      <Tag color={typeMeta.tagColor} className="resource-summary-tag">{typeMeta.label}</Tag>
                    </Typography.Title>
                    <Typography.Paragraph className="resource-summary-sub">
                      {t('连接地址', 'Endpoint')}：{current.host}:{current.port}
                      {current.clusterId ? ` · ${t('所属集群', 'Cluster')}：${clusterNameMap[current.clusterId] || '-'}` : ` · ${t('未加入集群', 'Not in any cluster')}`}
                    </Typography.Paragraph>
                  </div>
                  <Space size="large">
                    <Badge status={isOnline ? 'success' : 'default'} text={isOnline ? t('在线', 'Online') : t('离线', 'Offline')} />
                    <Badge status={metricsBadgeStatus as any} text={metricsBadgeText} />
                  </Space>
                </div>
                <div className="resource-summary-meta">
                  <Typography.Text type="secondary">
                    Prometheus：{current.promUrl ? <a href={current.promUrl} target="_blank" rel="noreferrer">{t('已配置', 'Configured')}</a> : t('未配置', 'Not set')}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {t('最近更新', 'Last update')}：{quickSummary ? new Date(quickSummary.timestamp).toLocaleTimeString() : '--'}
                  </Typography.Text>
                </div>
                <div className="resource-summary-grid">
                  <div className="resource-summary-metric">
                    <span className="resource-summary-metric__label">{t('系统 CPU', 'System CPU')}</span>
                    <span className="resource-summary-metric__value">{formatPercent(quickSummary?.sysCpu)}</span>
                    <Progress percent={Math.min(quickSummary?.sysCpu ?? 0, 100)} showInfo={false} strokeColor={pickGaugeColor(quickSummary?.sysCpu ?? 0)} />
                  </div>
                  <div className="resource-summary-metric">
                    <span className="resource-summary-metric__label">{t('进程 CPU', 'Process CPU')}</span>
                    <span className="resource-summary-metric__value">{formatPercent(quickSummary?.procCpu)}</span>
                    <Progress percent={Math.min(quickSummary?.procCpu ?? 0, 100)} showInfo={false} strokeColor={pickGaugeColor(quickSummary?.procCpu ?? 0)} />
                  </div>
                  <div className="resource-summary-metric">
                    <span className="resource-summary-metric__label">{t('内存使用率', 'Memory usage')}</span>
                    <span className="resource-summary-metric__value">{formatPercent(quickSummary?.memPercent)}</span>
                    <Progress percent={Math.min(quickSummary?.memPercent ?? 0, 100)} showInfo={false} strokeColor={pickGaugeColor(quickSummary?.memPercent ?? 0)} />
                  </div>
                  <div className="resource-summary-metric resource-summary-metric--wide">
                    <span className="resource-summary-metric__label">{t('网络吞吐', 'Network throughput')}</span>
                    <span className="resource-summary-metric__value">
                      {quickSummary
                        ? `${t('上行', 'Up')} ${formatThroughput(quickSummary.netTxBps)} · ${t('下行', 'Down')} ${formatThroughput(quickSummary.netRxBps)}`
                        : '--'}
                    </span>
                  </div>
                  <div className="resource-summary-metric">
                    <span className="resource-summary-metric__label">{t('写点数/秒', 'Write points / s')}</span>
                    <span className="resource-summary-metric__value">
                      {quickSummary ? `${Math.round(quickSummary.writePps).toLocaleString()} /s` : '--'}
                    </span>
                  </div>
                  <div className="resource-summary-metric">
                    <span className="resource-summary-metric__label">{t('连接数', 'Connections')}</span>
                    <span className="resource-summary-metric__value">
                      {quickSummary ? quickSummary.connections.toLocaleString() : '--'}
                    </span>
                  </div>
                </div>
                <div className="resource-summary-actions">
                  <Button type={sub === 'flow' ? 'primary' : 'default'} onClick={() => setSub('flow')}>
                    {t('监测数据流', 'Monitor flow')}
                  </Button>
                  <Button type={sub === 'load' ? 'primary' : 'default'} onClick={() => setSub('load')}>
                    {t('资源负载', 'Resource load')}
                  </Button>
                </div>
              </Card>
              <Card className="resource-content-card" bodyStyle={{ padding: 0 }}>
                <Tabs
                  className="resource-tabs node-detail-tabs"
                  activeKey={sub}
                  onChange={key => setSub(key as 'flow' | 'load')}
                  destroyInactiveTabPane={false}
                  items={[
                    { key: 'flow', label: t('监测数据流', 'Flow monitoring'), children: <div className="resource-tab-pane"><MonitorFlowPane nodeId={current.id} /></div> },
                    { key: 'load', label: t('资源负载', 'Resource load'), children: <div className="resource-tab-pane"><ResourceLoadPane nodeId={current.id} onSummaryUpdate={setQuickSummary} /></div> },
                  ]}
                />
              </Card>
            </Space>
          )}
        </Col>
      </Row>
    </div>
  )
}
