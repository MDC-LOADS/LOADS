import { Alert, Button, Card, Collapse, Divider, Empty, Popconfirm, Select, Space, Spin, Switch, Tag, Typography, message } from 'antd'
import React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteJson, getJson, postJson, putJson } from '../../api/client'
import { useNodes } from '../../context/NodeContext'
import { useI18n } from '../../context/LangContext'

type Hotspot = { label: string; start: string; end: string; count: number; nodeId?: string | null; nodeName?: string | null; templateId?: number; queryExample?: string }
type ClusterHotspot = { clusterId: string; clusterName?: string | null; clusterType?: string | null; hotspots: Hotspot[] }
type ClusterHotspotResponse = { generatedAt: string; clusters: ClusterHotspot[] }

type NodeMappingView = {
  cloudNodeId: string
  cloudNodeName: string
  edgeNodeId: string
  edgeNodeName: string
}

type PairView = {
  id: string
  cloudClusterId: string
  cloudClusterName?: string | null
  edgeClusterId: string
  edgeClusterName?: string | null
  createdAt?: string
  updatedAt?: string
  mappings: NodeMappingView[]
}

type ManagementResponse = {
  enabled: boolean
  intervalSeconds: number
  updatedAt?: string
  pairs: PairView[]
}

async function fetchClusterHotspots(): Promise<ClusterHotspotResponse> {
  return getJson('/api/hierarchy/cluster-hotspots')
}

async function fetchManagement(): Promise<ManagementResponse> {
  return getJson('/api/hierarchy/management')
}

const INTERVAL_OPTIONS = [5, 10, 15, 30, 60]

export default function LayeredDataPane() {
  const { clusters } = useNodes()
  const queryClient = useQueryClient()
  const { t } = useI18n()

  const managementQuery = useQuery<ManagementResponse, Error>({
    queryKey: ['auto-management'],
    queryFn: fetchManagement,
  })

  const clusterQuery = useQuery<ClusterHotspotResponse, Error>({
    queryKey: ['hierarchy-clusters'],
    queryFn: fetchClusterHotspots,
  })

  const updateSettings = useMutation({
    mutationFn: (payload: { enabled: boolean; intervalSeconds: number }) =>
      putJson<ManagementResponse>('/api/hierarchy/management', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auto-management'] })
      message.success(t('已更新自动管理设置', 'Auto management settings updated'))
    },
    onError: (err: any) => message.error(err?.message || t('更新失败', 'Update failed')),
  })

  const savePair = useMutation({
    mutationFn: (payload: { id?: string | null; cloudClusterId: string; edgeClusterId: string; nodeMappings: { cloudNodeId: string; edgeNodeId: string }[] }) =>
      postJson<ManagementResponse>('/api/hierarchy/management/pairs', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auto-management'] })
      message.success(t('已保存集群同步配置', 'Cluster sync configuration saved'))
    },
    onError: (err: any) => message.error(err?.message || t('保存配置失败', 'Failed to save configuration')),
  })

  const deletePair = useMutation({
    mutationFn: (id: string) => deleteJson(`/api/hierarchy/management/pairs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auto-management'] })
      message.success(t('已删除配置', 'Configuration deleted'))
    },
    onError: (err: any) => message.error(err?.message || t('删除失败', 'Delete failed')),
  })

  const [cloudClusterId, setCloudClusterId] = React.useState<string | undefined>()
  const [edgeClusterId, setEdgeClusterId] = React.useState<string | undefined>()
  const [nodeBindings, setNodeBindings] = React.useState<Record<string, string | undefined>>({})

  const cloudClusters = React.useMemo(() => clusters.filter(c => c.type === 'cloud'), [clusters])
  const edgeClusters = React.useMemo(() => clusters.filter(c => c.type === 'edge'), [clusters])

  const cloudCluster = React.useMemo(() => clusters.find(c => c.id === cloudClusterId) || null, [clusters, cloudClusterId])
  const edgeCluster = React.useMemo(() => clusters.find(c => c.id === edgeClusterId) || null, [clusters, edgeClusterId])

  const cloudNodes = cloudCluster?.nodes || []
  const edgeNodes = edgeCluster?.nodes || []

  const countsMatch = cloudCluster && edgeCluster && cloudNodes.length === edgeNodes.length

  React.useEffect(() => {
    if (!cloudCluster || !edgeCluster || !countsMatch) {
      setNodeBindings({})
      return
    }
    const newBindings: Record<string, string> = {}
    const unused = new Set(edgeNodes.map(n => n.id))
    for (const node of cloudNodes) {
      const match = edgeNodes.find(n => n.name && n.name === node.name && unused.has(n.id))
      if (match) {
        newBindings[node.id] = match.id
        unused.delete(match.id)
      }
    }
    for (const node of cloudNodes) {
      if (newBindings[node.id]) continue
      const next = Array.from(unused)[0]
      if (next) {
        newBindings[node.id] = next
        unused.delete(next)
      }
    }
    setNodeBindings(newBindings)
  }, [cloudCluster, edgeCluster, countsMatch, cloudNodes, edgeNodes])

  const handleBindingChange = (cloudNodeId: string, edgeNodeId?: string) => {
    setNodeBindings(prev => {
      const next = { ...prev }
      Object.entries(next).forEach(([cid, eid]) => {
        if (cid !== cloudNodeId && eid === edgeNodeId) {
          next[cid] = undefined
        }
      })
      next[cloudNodeId] = edgeNodeId
      return next
    })
  }

  const allBound = React.useMemo(() => {
    if (!countsMatch || !cloudCluster) return false
    const selected = Object.values(nodeBindings).filter(Boolean) as string[]
    if (selected.length !== cloudNodes.length) return false
    const unique = new Set(selected)
    return unique.size === cloudNodes.length
  }, [countsMatch, cloudCluster, nodeBindings, cloudNodes.length])

  const handleAddPair = async () => {
    if (!cloudCluster || !edgeCluster || !allBound) return
    const nodeMappings = cloudNodes.map(node => ({
      cloudNodeId: node.id,
      edgeNodeId: nodeBindings[node.id]!,
    }))
    try {
      await savePair.mutateAsync({
        cloudClusterId: cloudCluster.id,
        edgeClusterId: edgeCluster.id,
        nodeMappings,
      })
      setCloudClusterId(undefined)
      setEdgeClusterId(undefined)
      setNodeBindings({})
    } catch {
      // error handled by mutation onError
    }
  }

  if (managementQuery.isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
        <Spin tip={t('加载自动管理配置...', 'Loading auto-management settings...')} />
      </div>
    )
  }

  if (managementQuery.isError) {
    return <Alert type="error" message={t('无法加载自动管理配置', 'Failed to load auto-management settings')} description={managementQuery.error?.message} />
  }

  const management = managementQuery.data!
  const intervalMinutes = Math.round(management.intervalSeconds / 60)

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card title={t('自动冷热分区管理', 'Auto hot/cold partition management')}>
        <Space wrap size="large" align="center">
          <Space>
            <Typography.Text>{t('自动管理', 'Auto manage')}：</Typography.Text>
            <Switch
              checked={management.enabled}
              onChange={(checked) => updateSettings.mutate({ enabled: checked, intervalSeconds: management.intervalSeconds })}
              loading={updateSettings.isLoading}
            />
          </Space>
          <Space>
            <Typography.Text>{t('同步间隔（分钟）', 'Sync interval (minutes)')}：</Typography.Text>
            <Select
              value={intervalMinutes}
              style={{ width: 160 }}
              options={INTERVAL_OPTIONS.map(v => ({ value: v, label: t('{val} 分钟', '{val} min').replace('{val}', String(v)) }))}
              onChange={(mins) => updateSettings.mutate({ enabled: management.enabled, intervalSeconds: mins * 60 })}
              loading={updateSettings.isLoading}
            />
          </Space>
          {management.updatedAt && (
            <Typography.Text type="secondary">{t('最近更新', 'Last updated')}：{management.updatedAt}</Typography.Text>
          )}
        </Space>
      </Card>

      <Card title={t('配置云边集群同步', 'Configure cloud-edge synchronization')}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space size="large" wrap>
            <Space direction="vertical" size={4}>
              <Typography.Text>{t('选择云集群', 'Select cloud cluster')}</Typography.Text>
              <Select
                placeholder={t('选择云集群', 'Select cloud cluster')}
                style={{ minWidth: 220 }}
                value={cloudClusterId}
                onChange={setCloudClusterId}
                options={cloudClusters.map(c => ({ value: c.id, label: c.name || t('未命名云集群', 'Unnamed cloud cluster') }))}
                allowClear
              />
            </Space>
            <Space direction="vertical" size={4}>
              <Typography.Text>{t('选择边集群', 'Select edge cluster')}</Typography.Text>
              <Select
                placeholder={t('选择边集群', 'Select edge cluster')}
                style={{ minWidth: 220 }}
                value={edgeClusterId}
                onChange={setEdgeClusterId}
                options={edgeClusters.map(c => ({ value: c.id, label: c.name || t('未命名边集群', 'Unnamed edge cluster') }))}
                allowClear
              />
            </Space>
          </Space>

          {cloudCluster && edgeCluster && !countsMatch && (
            <Alert
              type="warning"
              message={t('节点数量不一致', 'Mismatched node counts')}
              description={t('请选择节点数量相同的云集群和边集群后再进行配置。', 'Please choose cloud & edge clusters with the same node count before configuring.')}
            />
          )}

          {countsMatch && cloudCluster && edgeCluster && (
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              <Divider orientation="left">{t('节点映射', 'Node mapping')}</Divider>
              {cloudNodes.map(node => {
                const selectedEdge = nodeBindings[node.id]
                const usedEdgeIds = Object.entries(nodeBindings)
                  .filter(([cid]) => cid !== node.id)
                  .map(([, eid]) => eid)
                  .filter(Boolean) as string[]
                const options = edgeNodes.map(edgeNode => ({
                  value: edgeNode.id,
                  label: edgeNode.name || `${edgeNode.host}:${edgeNode.port}`,
                  disabled: usedEdgeIds.includes(edgeNode.id),
                }))
                return (
                  <Space key={node.id} style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Tag color="blue">{node.name || `${node.host}:${node.port}`}</Tag>
                    <Select
                      placeholder={t('选择边节点', 'Select edge node')}
                      style={{ minWidth: 240 }}
                      value={selectedEdge}
                      options={options}
                      onChange={(val) => handleBindingChange(node.id, val)}
                    />
                  </Space>
                )
              })}
            </Space>
          )}

          <Button
            type="primary"
            disabled={!allBound || savePair.isLoading}
            loading={savePair.isLoading}
            onClick={handleAddPair}
          >
            {t('添加同步配置', 'Add synchronization configuration')}
          </Button>
        </Space>
      </Card>

      <Card title={t('已配置的云边集群对', 'Configured cloud-edge pairs')}>
        {management.pairs.length === 0 ? (
          <Empty description={t('暂无已配置的集群对', 'No configured pairs yet')} />
        ) : (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            {management.pairs.map(pair => (
              <Card
                key={pair.id}
                title={`${pair.cloudClusterName || t('云集群', 'Cloud cluster')} ⇄ ${pair.edgeClusterName || t('边集群', 'Edge cluster')}`}
                extra={
                  <Popconfirm
                    title={t('删除此配置？', 'Delete this configuration?')}
                    onConfirm={() => deletePair.mutate(pair.id)}
                    okButtonProps={{ loading: deletePair.isLoading }}
                  >
                    <Button danger type="link">{t('删除', 'Delete')}</Button>
                  </Popconfirm>
                }
              >
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  {pair.mappings.map(mapping => (
                    <Space key={`${pair.id}-${mapping.cloudNodeId}`} size="large">
                      <Tag color="blue">{mapping.cloudNodeName || mapping.cloudNodeId}</Tag>
                      <Typography.Text>→</Typography.Text>
                      <Tag color="gold">{mapping.edgeNodeName || mapping.edgeNodeId}</Tag>
                    </Space>
                  ))}
                  <Typography.Text type="secondary">
                    {t('创建时间：{created}，最近更新：{updated}', 'Created: {created}, Updated: {updated}').replace('{created}', pair.createdAt || '-').replace('{updated}', pair.updatedAt || '-')}
                  </Typography.Text>
                </Space>
              </Card>
            ))}
          </Space>
        )}
      </Card>

      <Card title={t('边集群热数据时间戳', 'Edge cluster hot data timeline')}>
        {clusterQuery.isLoading ? (
          <Spin tip={t('加载中...', 'Loading...')} />
        ) : clusterQuery.isError ? (
          <Alert type="error" message={t('无法加载热点数据', 'Failed to load hotspot data')} description={clusterQuery.error?.message} />
        ) : clusterQuery.data?.clusters?.length ? (
          <Collapse accordion>
            {clusterQuery.data.clusters
              .filter(cluster => cluster.clusterType === 'edge')
              .map(cluster => (
                <Collapse.Panel
                  key={cluster.clusterId}
                  header={`${cluster.clusterName || t('未命名边集群', 'Unnamed edge cluster')} · ${t('热节点 {count}', 'Hot nodes {count}').replace('{count}', String(cluster.hotspots.length))}`}
                >
                  {cluster.hotspots.length ? (
                    <Space direction="vertical" size={6} style={{ width: '100%' }}>
                      {cluster.hotspots.map(h => (
                        <Card
                          size="small"
                          key={`${cluster.clusterId}-${h.label}-${h.nodeId ?? ''}`}
                          title={t('节点 {name}', 'Node {name}').replace('{name}', h.nodeName || h.nodeId || t('未知', 'Unknown'))}
                          extra={<Tag color="volcano">{t('命中 {count}', 'Hits {count}').replace('{count}', String(h.count))}</Tag>}
                        >
                          <Typography.Paragraph style={{ marginBottom: 4 }}>
                            {t('时间范围：{start} ~ {end}', 'Time range: {start} ~ {end}')
                              .replace('{start}', h.start)
                              .replace('{end}', h.end || 'now()')}
                          </Typography.Paragraph>
                          {h.queryExample && (
                            <Typography.Paragraph copyable style={{ fontSize: 12, marginBottom: 0 }}>
                              {h.queryExample}
                            </Typography.Paragraph>
                          )}
                        </Card>
                      ))}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">{t('暂无热点信息', 'No hotspot information')}</Typography.Text>
                  )}
                </Collapse.Panel>
              ))}
          </Collapse>
        ) : (
          <Empty description={t('暂无热点数据', 'No hotspot data yet')} />
        )}
      </Card>
    </Space>
  )
}
