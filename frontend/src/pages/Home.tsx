import React from 'react'
import { Card, Typography, Space, Button, Table, Tag, Badge } from 'antd'
import { Link } from 'react-router-dom'
import { useNodes } from '../context/NodeContext'
import { useI18n } from '../context/LangContext'
import backgroundVisual from '../assets/background.png'

export default function Home() {
  const { nodes, statuses, clusters } = useNodes()
  const { t } = useI18n()
  const featureCards = React.useMemo(() => ([
    {
      key: 'nodes',
      title: t('全景节点管理', 'Unified Node Management'),
      description: t('统一查看云、边、端节点状态与健康度，支持拓扑分组与快速定位。',
        'View cloud/edge/end nodes in one place, with topology grouping and quick drill-down.'),
      link: '/nodes',
    },
    {
      key: 'monitor',
      title: t('多维资源监控', 'Multidimensional Monitoring'),
      description: t('实时采集 CPU、内存、磁盘等指标，细粒度洞察资源负载与趋势。',
        'Collect CPU, memory, disk metrics in real time to analyse workload trends.'),
      link: '/monitor',
    },
    {
      key: 'coexec',
      title: t('协同执行编排', 'Collaborative Execution'),
      description: t('以流程化方式下发任务，实现跨节点协同调度与自动化运维。',
        'Orchestrate cross-node tasks with workflow-style automation.'),
      link: '/coexec',
    },
    {
      key: 'sql',
      title: t('SQL 工作台', 'SQL Studio'),
      description: t('在线执行分析类 SQL，完成临时检索、排障诊断与结果导出。',
        'Run ad-hoc SQL for analytics, troubleshooting, and exporting results.'),
      link: '/sql',
    },
  ]), [t])
  const insightStats = React.useMemo(() => {
    const totalNodes = nodes.length
    const onlineNodes = nodes.filter(node => statuses[node.id]).length
    const clusterCount = clusters.length
    const uptimeRate = totalNodes ? Math.round((onlineNodes / totalNodes) * 100) : 0
    return [
      { label: t('接入节点', 'Registered Nodes'), value: totalNodes },
      { label: t('在线节点', 'Online Nodes'), value: onlineNodes },
      { label: t('在线率', 'Uptime'), value: `${uptimeRate}%` },
      { label: t('业务集群', 'Business Clusters'), value: clusterCount },
    ]
  }, [nodes, statuses, clusters, t])
  const clusterNameMap = React.useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of clusters) map[c.id] = c.name || '未命名集群'
    return map
  }, [clusters])
  return (
    <div className="home-page">
      <section className="home-hero">
        <img src={backgroundVisual} alt={t('云边端调度背景示意', 'Cloud-edge orchestration background')} className="home-hero__image" />
        <div className="home-hero__mask" />
        <div className="home-hero__content">
          <div className="brand-wrap">
            <Typography.Title level={1} className="brand-title hero-title">CED-DB-LOADS</Typography.Title>
            <div className="brand-underline w-40" />
            <div className="particle p1" />
            <div className="particle p2" />
            <div className="particle p3" />
            <div className="particle p4" />
          </div>
          <Typography.Paragraph className="hero-subtitle">
            {t('云、边、端一体化的时序管理与运维中枢，连接多源算力与数据资源，助力统一调度与实时洞察。',
              'Unified time-series management hub across cloud, edge, and device, enabling orchestrated scheduling and realtime insight.')}
          </Typography.Paragraph>
          <Typography.Paragraph className="hero-description">
            {t('快速接入节点、监控多维资源、协同编排运维任务，并通过 SQL 工作台进行临时查询与诊断。',
              'Quickly onboard nodes, monitor multi-dimensional resources, orchestrate operations, and diagnose with SQL Studio.')}
          </Typography.Paragraph>

          <div className="hero-stats">
            {insightStats.map(stat => (
              <div key={stat.label} className="hero-stat">
                <span className="hero-stat__value">{stat.value}</span>
                <span className="hero-stat__label">{stat.label}</span>
              </div>
            ))}
          </div>

          <div className="hero-actions">
            <Link to="/nodes">
              <Button type="primary" size="large" className="fancy-btn ripple-btn">
                {t('查看节点实时状态', 'View live node status')}
              </Button>
            </Link>
            <Link to="/monitor">
              <Button size="large" className="fancy-btn ripple-btn hero-secondary-btn">
                {t('打开资源监控', 'Open resource monitor')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="home-section home-feature-section">
        <Typography.Title level={3} className="section-title">
          {t('平台能力速览', 'Platform capabilities at a glance')}
        </Typography.Title>
        <Typography.Paragraph className="section-description">
          {t('覆盖节点管理、资源分析、协同执行、SQL 工作台等核心能力，帮助您高效完成云-边-端业务部署与运维。',
            'Covering node management, resource analytics, co-execution, and SQL Studio to streamline operations across cloud-edge-device.')}
        </Typography.Paragraph>
        <div className="home-feature-grid">
          {featureCards.map(feature => (
            <Card key={feature.key} className="feature-card" hoverable>
              <Typography.Title level={4} className="feature-card__title">{feature.title}</Typography.Title>
              <Typography.Paragraph className="feature-card__description">{feature.description}</Typography.Paragraph>
              <Link to={feature.link}>
                <Button type="link" className="feature-card__action">{t('立即体验', 'Try now')}</Button>
              </Link>
            </Card>
          ))}
        </div>
      </section>

      <section className="home-section">
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <Card title={t('快速入口', 'Quick access')} className="home-card">
            <Typography.Paragraph className="home-card__intro">
              {t('常用功能一键直达，快速切换到不同模块完成巡检、调度与分析。',
                'Jump quickly between modules for inspection, scheduling, and analytics.')}
            </Typography.Paragraph>
            <Space wrap>
              <Link to="/nodes"><Button type="primary" className="fancy-btn ripple-btn">{t('节点信息', 'Node Info')}</Button></Link>
              <Link to="/monitor"><Button className="fancy-btn ripple-btn">{t('资源监控', 'Resource Monitor')}</Button></Link>
              <Link to="/coexec"><Button className="fancy-btn ripple-btn">{t('协同执行', 'Co-Execution')}</Button></Link>
              <Link to="/sql"><Button className="fancy-btn ripple-btn">{t('SQL 工作台', 'SQL Studio')}</Button></Link>
            </Space>
          </Card>

          <Card title={t('节点概览', 'Node overview')} className="home-card">
            <Table
              size="middle"
              rowKey="id"
              dataSource={nodes}
              pagination={{ pageSize: 8 }}
              rowClassName={() => 'node-row'}
              columns={[
                { title: t('名称', 'Name'), dataIndex: 'name', key: 'name', width: 260,
                  render: (v: string, r: any) => (
                    <Space>
                      <Badge status={statuses[r.id] ? 'success' : 'default'} />
                      <span style={{ fontWeight: 500 }}>{v || `${r.host}:${r.port}`}</span>
                      <Tag color={r.type === 'cloud' ? 'blue' : 'orange'}>{t(r.type === 'cloud' ? '云' : '边', r.type === 'cloud' ? 'Cloud' : 'Edge')}</Tag>
                    </Space>
                  )
                },
                { title: 'IP', dataIndex: 'host', key: 'host', width: 180 },
                { title: t('端口', 'Port'), dataIndex: 'port', key: 'port', width: 100 },
                { title: t('所属集群', 'Cluster'), dataIndex: 'clusterId', key: 'cluster', width: 160,
                  render: (_: any, r: any) => <Typography.Text>{clusterNameMap[r.clusterId] || '-'}</Typography.Text>,
                },
                { title: t('状态', 'Status'), key: 'status', width: 120,
                  render: (_: any, r: any) => (
                    <Tag color={statuses[r.id] ? 'green' : 'default'}>{statuses[r.id] ? t('在线', 'Online') : t('离线', 'Offline')}</Tag>
                  )
                },
                { title: t('操作', 'Actions'), key: 'ops', width: 160,
                  render: (_: any, r: any) => (
                    <Space>
                      <Link to="/nodes">{t('详情', 'Details')}</Link>
                      <Link to="/sql">SQL</Link>
                    </Space>
                  )
                },
              ]}
            />
          </Card>
        </Space>
      </section>
    </div>
  )
}
