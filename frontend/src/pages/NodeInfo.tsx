import React from 'react'
import {
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Input,
  Progress,
  Row,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import type { TabsProps } from 'antd'
import {
  AreaChartOutlined,
  CloudOutlined,
  DatabaseOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import NodeSidebar from '../components/NodeSidebar'
import { useNodes } from '../context/NodeContext'
import DataExplorer from '../components/DataExplorer'
import { postJson } from '../api/client'
import type { NodeInfo } from '../context/NodeContext'
import { Link } from 'react-router-dom'
import { useI18n } from '../context/LangContext'

export default function NodeInfoPage() {
  const { nodes, selectedId, statuses, clusters, refreshStatuses } = useNodes()
  const { t } = useI18n()
  const [sub, setSub] = React.useState<NodeTabKey>('data')
  const [refreshing, setRefreshing] = React.useState(false)

  const current = React.useMemo(() => nodes.find(n => n.id === selectedId) || null, [nodes, selectedId])
  const currentCluster = React.useMemo(() => {
    if (!current) return null
    return clusters.find(c => c.id === current.clusterId) || null
  }, [current, clusters])
  const isOnline = current ? !!statuses[current.id] : false
  const typeMeta = React.useMemo<{ label: string; color: string; icon: React.ReactNode }>(() => {
    if (!current) return { label: t('未知类型', 'Unknown type'), color: 'default', icon: <ThunderboltOutlined /> }
    if (current.type === 'edge') {
      return { label: t('边缘节点', 'Edge node'), color: 'volcano', icon: <AreaChartOutlined /> }
    }
    return { label: t('云端节点', 'Cloud node'), color: 'geekblue', icon: <CloudOutlined /> }
  }, [current, t])

  const totalNodes = nodes.length
  const clusterNodeCount = currentCluster?.nodes.length ?? 0
  const clusterShare = totalNodes ? Math.round((clusterNodeCount / totalNodes) * 100) : 0
  const clusterTypeBreakdown = React.useMemo(() => {
    if (!currentCluster) return []
    const map = new Map<string, number>()
    currentCluster.nodes.forEach(n => {
      const key = t(n.type === 'edge' ? '边缘节点' : '云端节点', n.type === 'edge' ? 'Edge node' : 'Cloud node')
      map.set(key, (map.get(key) || 0) + 1)
    })
    return Array.from(map.entries()).map(([label, count]) => ({
      label,
      count,
      percent: clusterNodeCount ? Math.round((count / clusterNodeCount) * 100) : 0,
      color: label === '边缘节点'
        ? 'linear-gradient(90deg,#fa8c16,#ffbb76)'
        : 'linear-gradient(90deg,#1677ff,#65c8ff)',
    }))
  }, [currentCluster, clusterNodeCount, t])

  React.useEffect(() => {
    if (current) {
      try {
        localStorage.setItem('ced-client-config', JSON.stringify({
          host: current.host,
          port: current.port,
          username: current.username,
          password: current.password,
        }))
      } catch {}
    }
  }, [current])

  const onSelect = React.useCallback((n: NodeInfo) => {
    setSub('data')
    try {
      localStorage.setItem('ced-client-config', JSON.stringify({
        host: n.host,
        port: n.port,
        username: n.username,
        password: n.password,
      }))
    } catch {}
  }, [])

  const refreshNodeStatus = React.useCallback(async () => {
    try {
      setRefreshing(true)
      await refreshStatuses()
    } finally {
      setRefreshing(false)
    }
  }, [refreshStatuses])

  const nodeLabel = current ? `${current.name} (${current.host}:${current.port})` : undefined
  const tabItems: TabsProps['items'] = !current ? [] : [
  {
    key: 'data',
    label: (
      <span className="node-tab-label">
        <DatabaseOutlined />
        {t('数据管理', 'Data Explorer')}
      </span>
    ),
    children: (
      <div className="node-tab-pane">
        <DataExplorer key={`data-${current.id}`} nodeLabel={nodeLabel} />
      </div>
    ),
  },
  {
    key: 'sql',
    label: (
      <span className="node-tab-label">
        <ThunderboltOutlined />
        {t('SQL 操作', 'SQL Console')}
      </span>
    ),
    children: (
      <div className="node-tab-pane">
        <NodeSqlPane key={`sql-${current.id}`} nodeId={current.id} nodeLabel={nodeLabel} />
      </div>
    ),
  },
  {
    key: 'conf',
    label: (
      <span className="node-tab-label">
        <AreaChartOutlined />
        {t('节点配置', 'Node config')}
      </span>
    ),
    children: (
      <div className="node-tab-pane">
        <NodeConfigPane current={current} clusterName={currentCluster?.name} />
      </div>
    ),
  },
];

  return (
    <div className="node-info-page">
      <Row gutter={20}>
        <Col span={6}>
          <Card className="node-sidebar-card" bodyStyle={{ padding: 16 }}>
            <NodeSidebar onSelect={onSelect} />
          </Card>
        </Col>
        <Col span={18}>
          {!current ? (
            <Card className="node-empty-hero">
              <div className="node-empty-icon">
                <DatabaseOutlined />
              </div>
              <Typography.Title level={4}>{t('欢迎接入节点', 'Welcome! Connect your nodes')}</Typography.Title>
              <Typography.Paragraph type="secondary">
                {t('连接云、边、端节点后，可在此处执行数据管理、SQL 诊断与配置维护。',
                  'Once nodes are connected, you can browse data, run SQL diagnostics, and maintain configs here.')}
              </Typography.Paragraph>
              <ul>
                <li>{t('统一查看节点概览、实时状态与集群归属', 'Unified overview of nodes, status, and clusters')}</li>
                <li>{t('快速切换到 SQL 操作与数据浏览', 'Quickly jump to SQL & data explorers')}</li>
                <li>{t('同步节点配置，便于协同运维', 'Sync configs to ease collaborative ops')}</li>
              </ul>
              <div className="node-empty-actions">
                <Link to="/nodes">
                  <Button type="primary" icon={<PlusOutlined />}>{t('新增节点', 'Add node')}</Button>
                </Link>
                <Link to="/monitor">
                  <Button>{t('查看资源监控', 'View monitor')}</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              <Card className="node-summary-card">
                <div className="node-summary-header">
                  <div>
                    <Typography.Title level={4} className="node-summary-title">
                      {current.name || `${current.host}:${current.port}`}
                      <Tag color={typeMeta.color} className="node-summary-tag">
                        <span className="node-summary-tag__icon">{typeMeta.icon}</span>
                        <span>{typeMeta.label}</span>
                      </Tag>
                    </Typography.Title>
                    <Typography.Paragraph className="node-summary-sub">
                      {t('连接地址', 'Endpoint')}：{current.host}:{current.port}
                      {currentCluster ? ` · ${t('所属集群', 'Cluster')}：${currentCluster.name}` : ` · ${t('未加入集群', 'Not in any cluster')}`}
                    </Typography.Paragraph>
                  </div>
                  <Space size="large">
                    <Badge status={isOnline ? 'success' : 'default'} text={isOnline ? t('在线', 'Online') : t('离线', 'Offline')} className="node-summary-status" />
                    <Button
                      icon={<ReloadOutlined />}
                      loading={refreshing}
                      onClick={refreshNodeStatus}
                      className="node-summary-refresh"
                    >
                      {t('刷新状态', 'Refresh status')}
                    </Button>
                  </Space>
                </div>

                <Row gutter={16} className="node-summary-metrics">
                  <Col span={6}>
                    <div className="node-summary-metric">
                      <span className="node-summary-metric__label">{t('登录账号', 'Login user')}</span>
                      <span className="node-summary-metric__value">{current.username || t('未配置', 'Not set')}</span>
                      <span className="node-summary-metric__hint">{t('用于节点认证与 SQL 访问', 'Used for authentication & SQL access')}</span>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div className="node-summary-metric">
                      <span className="node-summary-metric__label">{t('节点类型', 'Node type')}</span>
                      <span className="node-summary-metric__value">{typeMeta.label}</span>
                      <span className="node-summary-metric__hint">{t('用于调度策略', 'Affects scheduling strategy')}</span>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div className="node-summary-metric">
                      <span className="node-summary-metric__label">{t('所在集群', 'Cluster')}</span>
                      <span className="node-summary-metric__value">{currentCluster?.name ?? '未分配'}</span>
                      <span className="node-summary-metric__hint">{t('{count} 个节点', '{count} nodes').replace('{count}', String(clusterNodeCount))}</span>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div className="node-summary-metric">
                      <span className="node-summary-metric__label">Prometheus</span>
                      <span className="node-summary-metric__value">{current.promUrl ? t('已配置', 'Configured') : t('未配置', 'Not set')}</span>
                      <span className="node-summary-metric__hint">
                        {current.promUrl ? t('可用作监控指标采集', 'Ready for metrics scraping') : t('建议配置监控上报地址', 'Consider configuring metrics endpoint')}
                      </span>
                    </div>
                  </Col>
                </Row>
              </Card>

              <Row gutter={16}>
                <Col span={12}>
                  <Card className="node-analytics-card" title={t('集群容量概览', 'Cluster capacity overview')}>
                    <Space direction="vertical" style={{ width: '100%' }} size="large">
                      <div>
                        <Typography.Text className="node-analytics-label">{t('集群节点占比', 'Cluster node share')}</Typography.Text>
                        <Progress
                          percent={clusterShare}
                          strokeWidth={12}
                          strokeColor={{ from: '#1677ff', to: '#52c41a' }}
                          trailColor="#e6f4ff"
                        />
                        <Typography.Text type="secondary">
                          {t('当前集群包含 {count} 个节点，占全部节点的 {share}%。',
                            'This cluster contains {count} nodes, taking {share}% of all nodes.')
                            .replace('{count}', String(clusterNodeCount)).replace('{share}', String(clusterShare))}
                        </Typography.Text>
                      </div>
                      <div>
                        <Typography.Text className="node-analytics-label">{t('类型分布', 'Type breakdown')}</Typography.Text>
                        <div className="node-type-breakdown">
                          {clusterTypeBreakdown.length === 0 ? (
                            <Typography.Text type="secondary">{t('暂无类型统计', 'No type stats yet')}</Typography.Text>
                          ) : clusterTypeBreakdown.map(item => (
                            <div key={item.label} className="node-type-breakdown__item">
                              <span className="node-type-breakdown__tag">{item.label}</span>
                              <div className="node-type-breakdown__bar">
                                <span
                                  className="node-type-breakdown__fill"
                                  style={{ width: `${Math.max(item.percent, 6)}%`, background: item.color }}
                                />
                              </div>
                              <span className="node-type-breakdown__value">
                                {t('{count} 台', '{count} nodes').replace('{count}', String(item.count))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </Space>
                  </Card>
                </Col>
                <Col span={12}>
                  <Card className="node-analytics-card" title={t('连接参数', 'Connection parameters')}>
                    <Descriptions column={1} colon={false} labelStyle={{ color: '#8c8c8c' }}>
                      <Descriptions.Item label={t('主机', 'Host')}>
                        <Typography.Text copyable>{current.host}</Typography.Text>
                      </Descriptions.Item>
                      <Descriptions.Item label={t('端口', 'Port')}>{current.port}</Descriptions.Item>
                      <Descriptions.Item label={t('用户名', 'User')}>{current.username}</Descriptions.Item>
                      <Descriptions.Item label="Prometheus">
                        {current.promUrl ? (
                          <Typography.Link href={current.promUrl} target="_blank" rel="noreferrer">
                            {current.promUrl}
                          </Typography.Link>
                        ) : t('未配置', 'Not set')}
                      </Descriptions.Item>
                    </Descriptions>
                    <Typography.Paragraph type="secondary" className="node-analytics-hint">
                      {t('如需修改参数，可在左侧操作栏中编辑节点信息。',
                        'To modify credentials, edit node info from the sidebar.')}
                    </Typography.Paragraph>
                  </Card>
                </Col>
              </Row>

              <Card className="node-detail-card">
                <Tabs
                  className="node-detail-tabs"
                  activeKey={sub}
                  onChange={key => setSub(key as NodeTabKey)}
                  items={tabItems}
                />
              </Card>
            </Space>
          )}
        </Col>
      </Row>
    </div>
  )
}

type NodeTabKey = 'data' | 'sql' | 'conf'

function NodeSqlPane({ nodeLabel, nodeId }: { nodeLabel?: string; nodeId?: string }) {
  const [sql, setSql] = React.useState('show databases')
  const [result, setResult] = React.useState<{ columns: string[]; rows: string[][] } | null>(null)
  const [loading, setLoading] = React.useState(false)
  const { t } = useI18n()

  React.useEffect(() => {
    setResult(null)
  }, [nodeId])

  const execute = React.useCallback(async () => {
    setLoading(true)
    try {
      const r = await postJson('/api/query/sql', { sql })
      setResult(r)
    } finally {
      setLoading(false)
    }
  }, [sql])

  return (
    <div className="node-sql-pane">
      <Typography.Title level={5} className="node-tab-pane__title">
        {t('SQL 操作', 'SQL Console')}{nodeLabel ? `（${nodeLabel}）` : ''}
      </Typography.Title>
      <Typography.Paragraph type="secondary" className="node-tab-pane__hint">
        {t('可执行临时检索或诊断语句，结果将在下方表格实时返回。', 'Run ad-hoc queries and view results instantly below.')}
      </Typography.Paragraph>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Input.TextArea rows={4} value={sql} onChange={e => setSql(e.target.value)} />
        <Space>
          <Button type="primary" loading={loading} onClick={execute}>{t('执行', 'Run')}</Button>
          <Button onClick={() => setSql('show databases')}>{t('重置语句', 'Reset')}</Button>
        </Space>
        <div className="node-sql-result">
          {result ? (
            <Table
              size="small"
              pagination={{ pageSize: 10 }}
              scroll={{ x: 'max-content' }}
              columns={result.columns.map((c, i) => ({ title: c, dataIndex: `col-${i}` }))}
              dataSource={result.rows.map((row, rowIndex) => ({
                key: rowIndex,
                ...Object.fromEntries(row.map((value, colIndex) => [`col-${colIndex}`, value])),
              }))}
            />
          ) : (
            <Typography.Text type="secondary">{t('执行结果将在此处展示', 'Query results will appear here')}</Typography.Text>
          )}
        </div>
      </Space>
    </div>
  )
}

function NodeConfigPane({ current, clusterName }: { current: NodeInfo; clusterName?: string | null }) {
  const { t } = useI18n()
  return (
    <div className="node-config-pane">
      <Typography.Title level={5} className="node-tab-pane__title">{t('节点配置详情', 'Node configuration')}</Typography.Title>
      <Typography.Paragraph type="secondary" className="node-tab-pane__hint">
        {t('该信息会在任务编排与 SQL 执行时用于连接目标节点。', 'These parameters are used when dispatching tasks and running SQL.')}
      </Typography.Paragraph>
      <Descriptions column={2} colon={false} labelStyle={{ color: '#8c8c8c' }}>
        <Descriptions.Item label={t('节点名称', 'Node name')}>{current.name || t('未命名节点', 'Unnamed')}</Descriptions.Item>
        <Descriptions.Item label={t('所属集群', 'Cluster')}>{clusterName || t('未分配', 'Unassigned')}</Descriptions.Item>
        <Descriptions.Item label={t('节点类型', 'Type')}>{current.type === 'edge' ? t('边缘节点', 'Edge node') : t('云端节点', 'Cloud node')}</Descriptions.Item>
        <Descriptions.Item label="ID">{current.id}</Descriptions.Item>
        <Descriptions.Item label={t('主机', 'Host')}>{current.host}</Descriptions.Item>
        <Descriptions.Item label={t('端口', 'Port')}>{current.port}</Descriptions.Item>
        <Descriptions.Item label={t('用户名', 'User')}>{current.username}</Descriptions.Item>
        <Descriptions.Item label="Prometheus">
          {current.promUrl ? (
            <Typography.Link href={current.promUrl} target="_blank" rel="noreferrer">
              {current.promUrl}
            </Typography.Link>
          ) : t('未配置', 'Not set')}
        </Descriptions.Item>
      </Descriptions>
      <Typography.Paragraph type="secondary" className="node-tab-pane__footer">
        {t('若需修改账号或连接信息，请使用节点列表中的编辑操作。', 'Edit the node from the sidebar to update credentials or endpoints.')}
      </Typography.Paragraph>
    </div>
  )
}
