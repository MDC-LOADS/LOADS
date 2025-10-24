import { ClusterOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { Badge, Button, Form, Input, InputNumber, List, Modal, Popconfirm, Select, Space, Tag, Tooltip, Typography, message } from 'antd'
import React from 'react'
import { ClusterInfo, NodeInfo, useNodes } from '../context/NodeContext'
import { useI18n } from '../context/LangContext'

const CLUSTER_SCROLL_STYLE: React.CSSProperties = {
  maxHeight: 'calc(100vh - 260px)',
  overflowY: 'auto',
  paddingRight: 4,
}

export default function NodeSidebar({
  onSelect,
}: {
  onSelect?: (n: NodeInfo) => void
}) {
  const {
    clusters,
    selectedClusterId,
    selectedId,
    selectNode,
    addCluster,
    updateCluster,
    deleteCluster,
    addNode,
    updateNode,
    deleteNode,
    reorderClusters,
    reorderNodes,
    statuses,
  } = useNodes()
  const { t } = useI18n()

  const [kw, setKw] = React.useState('')
  const [clusterModal, setClusterModal] = React.useState<{ mode: 'add' | 'edit'; cluster?: ClusterInfo } | null>(null)
  const [nodeModal, setNodeModal] = React.useState<{ mode: 'add' | 'edit'; clusterId: string; node?: NodeInfo } | null>(null)
  const [clusterForm] = Form.useForm()
  const [nodeForm] = Form.useForm()
  const [nodeDragging, setNodeDragging] = React.useState<{ clusterId: string; nodeId: string } | null>(null)
  const [nodeHover, setNodeHover] = React.useState<{ clusterId: string; index: number | 'end' } | null>(null)
  const [clusterDraggingId, setClusterDraggingId] = React.useState<string | null>(null)
  const [clusterHoverIndex, setClusterHoverIndex] = React.useState<number | null>(null)
  const [expandedClusters, setExpandedClusters] = React.useState<string[]>(() => (selectedClusterId ? [selectedClusterId] : []))

  React.useEffect(() => {
    if (selectedClusterId && !expandedClusters.includes(selectedClusterId)) {
      setExpandedClusters(prev => [...prev, selectedClusterId])
    }
  }, [selectedClusterId, expandedClusters])

  const typeKeywords = React.useMemo(() => ({
    cloud: [t('云', 'Cloud'), 'cloud'],
    edge: [t('边', 'Edge'), 'edge'],
  }), [t])

  const filteredClusters = React.useMemo(
    () => filterClusters(clusters, kw, typeKeywords),
    [clusters, kw, typeKeywords],
  )

  const currentNodeCluster = React.useMemo(() => {
    if (!nodeModal) return null
    return clusters.find(c => c.id === nodeModal.clusterId) || null
  }, [nodeModal, clusters])

  const openAddCluster = () => {
    clusterForm.resetFields()
    clusterForm.setFieldsValue({ type: 'cloud' })
    setClusterModal({ mode: 'add' })
  }

  const openEditCluster = (cluster: ClusterInfo) => {
    clusterForm.setFieldsValue({ name: cluster.name, type: cluster.type })
    setClusterModal({ mode: 'edit', cluster })
  }

  const submitCluster = async () => {
    try {
      const values = await clusterForm.validateFields()
      if (clusterModal?.mode === 'add') {
        await addCluster({ name: values.name.trim(), type: values.type })
        message.success(t('集群已添加', 'Cluster added'))
      } else if (clusterModal?.mode === 'edit' && clusterModal.cluster) {
        await updateCluster(clusterModal.cluster.id, { name: values.name.trim() })
        message.success(t('集群已更新', 'Cluster updated'))
      }
      setClusterModal(null)
      clusterForm.resetFields()
    } catch (e: any) {
      if (e?.errorFields) return
      message.error(e?.message || t('操作失败', 'Operation failed'))
    }
  }

  const openAddNode = (clusterId: string) => {
    nodeForm.resetFields()
    nodeForm.setFieldsValue({ port: 6667 })
    setNodeModal({ mode: 'add', clusterId })
  }

  const openEditNode = (clusterId: string, node: NodeInfo) => {
    nodeForm.setFieldsValue({
      name: node.name,
      host: node.host,
      port: node.port,
      username: node.username,
      password: node.password,
      promUrl: node.promUrl,
    })
    setNodeModal({ mode: 'edit', clusterId, node })
  }

  const submitNode = async () => {
    if (!nodeModal) return
    try {
      const values = await nodeForm.validateFields()
      if (nodeModal.mode === 'add') {
        await addNode(nodeModal.clusterId, values)
        message.success(t('节点已添加', 'Node added'))
      } else if (nodeModal.mode === 'edit' && nodeModal.node) {
        await updateNode(nodeModal.clusterId, nodeModal.node.id, values)
        message.success(t('节点已更新', 'Node updated'))
      }
      setNodeModal(null)
      nodeForm.resetFields()
    } catch (e: any) {
      if (e?.errorFields) return
      message.error(e?.message || t('操作失败', 'Operation failed'))
    }
  }

  const onClusterDropBefore = async (beforeId: string | null) => {
    if (!clusterDraggingId) return
    const order = clusters.map(c => c.id)
    const from = order.indexOf(clusterDraggingId)
    if (from < 0) return
    order.splice(from, 1)
    let insertIndex = beforeId ? order.indexOf(beforeId) : order.length
    if (insertIndex < 0) insertIndex = order.length
    order.splice(insertIndex, 0, clusterDraggingId)
    try {
      await reorderClusters(order)
      message.success(t('集群顺序已更新', 'Cluster order updated'))
    } catch (e: any) {
      message.error(e?.message || t('调整集群顺序失败', 'Failed to reorder clusters'))
    } finally {
      setClusterDraggingId(null)
      setClusterHoverIndex(null)
    }
  }

  const onDropNode = async (clusterId: string, targetIndex: number) => {
    if (!nodeDragging || nodeDragging.clusterId !== clusterId) return
    const cluster = clusters.find(c => c.id === clusterId)
    if (!cluster) return
    const ids = cluster.nodes.map(n => n.id)
    const fromIndex = ids.indexOf(nodeDragging.nodeId)
    if (fromIndex < 0) return
    const newOrder = [...ids]
    const [moving] = newOrder.splice(fromIndex, 1)
    let insertIndex = targetIndex
    if (insertIndex > newOrder.length) insertIndex = newOrder.length
    if (fromIndex < targetIndex) insertIndex -= 1
    if (insertIndex < 0) insertIndex = 0
    newOrder.splice(insertIndex, 0, moving)
    try {
      await reorderNodes(clusterId, newOrder)
      message.success(t('节点顺序已更新', 'Node order updated'))
    } catch (e: any) {
      message.error(e?.message || t('调整节点顺序失败', 'Failed to reorder nodes'))
    } finally {
      setNodeDragging(null)
      setNodeHover(null)
    }
  }

  const toggleCluster = (id: string) => {
    setExpandedClusters(prev => (
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    ))
  }

  const renderClusterDropZone = (index: number, beforeId: string | null) => {
    const active = clusterHoverIndex === index
    return (
      <div
        key={`cluster-drop-${beforeId ?? 'end'}`}
        onDragOver={e => {
          if (!clusterDraggingId) return
          e.preventDefault()
          setClusterHoverIndex(index)
        }}
        onDragLeave={() => setClusterHoverIndex(prev => (prev === index ? null : prev))}
        onDrop={e => {
          if (!clusterDraggingId) return
          e.preventDefault()
          onClusterDropBefore(beforeId)
        }}
        style={{
          height: active ? 10 : 6,
          margin: active ? '4px 0' : '2px 0',
          borderRadius: 4,
          border: active ? '2px dashed #1677ff' : '1px dashed transparent',
        }}
      />
    )
  }

  const renderCluster = (cluster: ClusterInfo) => {
    const isExpanded = expandedClusters.includes(cluster.id)
    const clusterCardClass = [
      'node-sidebar__cluster-card',
      isExpanded ? 'node-sidebar__cluster-card--expanded' : '',
    ].filter(Boolean).join(' ')
    return (
      <div
        key={cluster.id}
        draggable
        onDragStart={e => {
          setClusterDraggingId(cluster.id)
          setClusterHoverIndex(null)
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={() => {
          setClusterDraggingId(null)
          setClusterHoverIndex(null)
        }}
        className={clusterCardClass}
      >
        <div
          className="node-sidebar__cluster-header"
          onClick={() => toggleCluster(cluster.id)}
        >
          <div className="node-sidebar__cluster-topline">
            <div className="node-sidebar__cluster-main">
              <ClusterOutlined style={{ color: '#1677ff' }} />
              <Typography.Text strong className="node-sidebar__cluster-name">
                {cluster.name || t('未命名集群', 'Unnamed cluster')}
              </Typography.Text>
            </div>
            <div className="node-sidebar__cluster-tags">
              <Tag color={cluster.type === 'cloud' ? 'blue' : 'orange'}>
                {cluster.type === 'cloud' ? t('云集群', 'CC') : t('边集群', 'EC')}
              </Tag>
              <Tag color="geekblue">{t('{count} 节点', '{count} ND').replace('{count}', String(cluster.nodes.length))}</Tag>
            </div>
          </div>
          <Space size={10} className="node-sidebar__cluster-actions" onClick={e => e.stopPropagation()}>
            <Tooltip title={t('添加节点', 'Add node')}>
              <span
                role="button"
                tabIndex={0}
                onClick={() => openAddNode(cluster.id)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') openAddNode(cluster.id) }}
              >
                <PlusOutlined />
              </span>
            </Tooltip>
            <Tooltip title={t('编辑集群', 'Edit cluster')}>
              <span
                role="button"
                tabIndex={0}
                onClick={() => openEditCluster(cluster)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') openEditCluster(cluster) }}
              >
                <EditOutlined />
              </span>
            </Tooltip>
            <Popconfirm
              title={t('删除集群？', 'Delete this cluster?')}
              description={t('删除后将移除集群内的所有节点，是否继续？', 'Deleting will remove all nodes inside. Continue?')}
              onConfirm={async () => {
                try {
                  await deleteCluster(cluster.id)
                  message.success(t('集群已删除', 'Cluster deleted'))
                } catch (e: any) {
                  message.error(e?.message || t('删除集群失败', 'Failed to delete cluster'))
                }
              }}
            >
              <span style={{ cursor: 'pointer', color: '#ff4d4f' }}><DeleteOutlined /></span>
            </Popconfirm>
          </Space>
        </div>

        {isExpanded && (
          <div className="node-sidebar__cluster-body">
            <List
              size="small"
              className="node-sidebar__node-list"
              dataSource={cluster.nodes}
              locale={{ emptyText: <Typography.Text type="secondary">{t('暂无节点', 'No nodes yet')}</Typography.Text> }}
              renderItem={(node, idx) => {
                const isSelected = selectedId === node.id
                const isOnline = !!statuses[node.id]
                const hoverActive = nodeHover && nodeHover.clusterId === cluster.id && nodeHover.index === idx
                return (
                  <List.Item
                    key={node.id}
                    draggable
                    onDragStart={() => {
                      setNodeDragging({ clusterId: cluster.id, nodeId: node.id })
                    }}
                    onDragOver={e => {
                      e.preventDefault()
                      setNodeHover({ clusterId: cluster.id, index: idx })
                    }}
                    onDrop={e => {
                      e.preventDefault()
                      onDropNode(cluster.id, idx)
                    }}
                    onDragEnd={() => {
                      setNodeDragging(null)
                      setNodeHover(null)
                    }}
                    className={[
                      'node-sidebar__node-item',
                      isSelected ? 'node-sidebar__node-item--active' : '',
                      hoverActive ? 'node-sidebar__node-item--droptarget' : '',
                    ].filter(Boolean).join(' ')}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      className="node-sidebar__node-trigger"
                      onClick={() => {
                        selectNode(cluster.id, node.id)
                        onSelect?.(node)
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          selectNode(cluster.id, node.id)
                          onSelect?.(node)
                        }
                      }}
                    >
                      <div className="node-sidebar__node-header">
                        <Space size={8} wrap>
                          <Badge status={isOnline ? 'success' : 'default'} />
                          <span className="node-sidebar__node-name">{node.name || `${node.host}:${node.port}`}</span>
                          <Tag color={node.type === 'cloud' ? 'blue' : 'orange'} className="node-sidebar__node-type-tag">
                            {node.type === 'cloud' ? t('云', 'Cloud') : t('边', 'Edge')}
                          </Tag>
                        </Space>
                        <Space size={12} className="node-sidebar__node-actions" onClick={e => e.stopPropagation()}>
                          <Tooltip title={t('编辑节点','Edit node')}>
                            <span
                              role="button"
                              tabIndex={0}
                              className="node-sidebar__node-action"
                              onClick={() => openEditNode(cluster.id, node)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') openEditNode(cluster.id, node)
                              }}
                            >
                              <EditOutlined />
                            </span>
                          </Tooltip>
                          <Popconfirm
                            title={t('删除节点？','Delete node?')}
                            onConfirm={async () => {
                              try {
                                await deleteNode(cluster.id, node.id)
                                message.success(t('节点已删除','Node has been deleted'))
                              } catch (e: any) {
                                message.error(e?.message || t('删除节点失败','Fail to delete node'))
                              }
                            }}
                          >
                            <span
                              role="button"
                              tabIndex={0}
                              className="node-sidebar__node-action node-sidebar__node-action--danger"
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  e.stopPropagation()
                                }
                              }}
                            >
                              <DeleteOutlined />
                            </span>
                          </Popconfirm>
                        </Space>
                      </div>
                      <div className="node-sidebar__node-meta">
                        <Typography.Text type="secondary">{node.host}:{node.port}</Typography.Text>
                        <span className="node-sidebar__node-divider">·</span>
                        <Typography.Text type="secondary">{t('账号','User:')}{node.username}</Typography.Text>
                        {node.promUrl ? (
                          <>
                            <span className="node-sidebar__node-divider">·</span>
                            <Typography.Text type="secondary">{t('监控已接入','Met: OK')}</Typography.Text>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </List.Item>
                )
              }}
            />

            <div
              className={[
                'node-sidebar__node-dropzone',
                nodeHover && nodeHover.clusterId === cluster.id && nodeHover.index === 'end'
                  ? 'node-sidebar__node-dropzone--active'
                  : '',
              ].filter(Boolean).join(' ')}
              onDragOver={e => {
                if (!nodeDragging || nodeDragging.clusterId !== cluster.id) return
                e.preventDefault()
                setNodeHover({ clusterId: cluster.id, index: 'end' })
              }}
              onDrop={e => {
                if (!nodeDragging || nodeDragging.clusterId !== cluster.id) return
                e.preventDefault()
                onDropNode(cluster.id, cluster.nodes.length)
              }}
            />
          </div>
        )}
      </div>
    )
  }

  const clusterList: React.ReactNode[] = []
  clusterList.push(renderClusterDropZone(0, filteredClusters[0]?.id ?? null))
  filteredClusters.forEach((cluster, idx) => {
    clusterList.push(renderCluster(cluster))
    const nextId = filteredClusters[idx + 1]?.id ?? null
    clusterList.push(renderClusterDropZone(idx + 1, nextId))
  })

  return (
    <div className="node-sidebar">
      <Space direction="vertical" style={{ width: '100%' }} size="small" className="node-sidebar__controls">
        <Input.Search allowClear placeholder={t('搜索集群或节点', 'Search clusters or nodes')} onChange={e => setKw(e.target.value)} />
        <Button type="primary" icon={<PlusOutlined />} block onClick={openAddCluster}>{t('添加集群', 'Add cluster')}</Button>
      </Space>

      <div className="node-sidebar__scroll" style={CLUSTER_SCROLL_STYLE}>
        <Space direction="vertical" style={{ width: '100%' }} size={1}>
          {clusterList}
        </Space>
      </div>

      <Modal
        open={!!clusterModal}
        title={clusterModal?.mode === 'add' ? t('新增集群', 'New cluster') : t('编辑集群', 'Edit cluster')}
        okText={t('保存', 'Save')}
        onCancel={() => setClusterModal(null)}
        onOk={submitCluster}
      >
        <Form form={clusterForm} layout="vertical">
          <Form.Item label={t('集群名称', 'Cluster name')} name="name" rules={[{ required: true, message: t('请输入集群名称', 'Please enter cluster name') }]}> 
            <Input placeholder={t('例如：核心集群', 'e.g. Core cluster')} />
          </Form.Item>
          <Form.Item label={t('集群类型', 'Cluster type')} name="type" rules={[{ required: true, message: t('请选择集群类型', 'Please select cluster type') }]}> 
            <Select
              options={[
                { value: 'cloud', label: t('云集群', 'Cloud cluster') },
                { value: 'edge', label: t('边集群', 'Edge cluster') },
              ]}
              disabled={clusterModal?.mode === 'edit'}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={!!nodeModal}
        title={nodeModal?.mode === 'add' ? t('新增节点', 'New node') : t('编辑节点', 'Edit node')}
        okText={t('保存', 'Save')}
        onCancel={() => { setNodeModal(null); nodeForm.resetFields() }}
        onOk={submitNode}
      >
        <Form form={nodeForm} layout="vertical">
          {currentNodeCluster && (
            <Form.Item label={t('节点类型', 'Node type')}>
              <Space size={8}>
                <Tag color={currentNodeCluster.type === 'cloud' ? 'blue' : 'orange'}>
                  {currentNodeCluster.type === 'cloud' ? t('云节点', 'Cloud node') : t('边节点', 'Edge node')}
                </Tag>
                <Typography.Text type="secondary">{t('类型随集群自动设置', 'Type follows cluster setting')}</Typography.Text>
              </Space>
            </Form.Item>
          )}
          <Form.Item label={t('名称', 'Name')} name="name" rules={[{ required: true, message: t('请输入节点名称', 'Please enter node name') }]}> 
            <Input placeholder={t('节点名称', 'Node name')} />
          </Form.Item>
          <Form.Item label="IP" name="host" rules={[{ required: true, message: t('请输入 IP', 'Please enter IP address') }]}> 
            <Input placeholder="127.0.0.1" />
          </Form.Item>
          <Form.Item label={t('端口', 'Port')} name="port" rules={[{ required: true, message: t('请输入端口', 'Please enter port') }]}> 
            <InputNumber style={{ width: '100%' }} placeholder={6667} />
          </Form.Item>
          <Form.Item label={t('账号', 'Username')} name="username" rules={[{ required: true, message: t('请输入账号', 'Please enter username') }]}> 
            <Input placeholder="root" />
          </Form.Item>
          <Form.Item label={t('密码', 'Password')} name="password" rules={[{ required: true, message: t('请输入密码', 'Please enter password') }]}> 
            <Input.Password placeholder="root" />
          </Form.Item>
          <Form.Item label={t('Prometheus /metrics 地址 (可选)', 'Prometheus /metrics URL (optional)')} name="promUrl">
            <Input placeholder="http://127.0.0.1:9091/metrics" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

function filterClusters(
  clusters: ClusterInfo[],
  kw: string,
  typeKeywords: Record<string, string[]>,
): ClusterInfo[] {
  if (!kw.trim()) return clusters
  const term = kw.trim().toLowerCase()
  const result: ClusterInfo[] = []
  for (const cluster of clusters) {
    const typeKeys = typeKeywords[cluster.type || ''] || []
    const typeMatches = typeKeys.some(label => label.toLowerCase().includes(term))
    const clusterHit = (cluster.name || '').toLowerCase().includes(term)
      || typeMatches
      || (cluster.type || '').toLowerCase().includes(term)
    const nodeHits = cluster.nodes.filter(node => matchNode(node, term, typeKeywords))
    if (clusterHit) {
      result.push({ ...cluster, nodes: nodeHits.length ? nodeHits : cluster.nodes })
    } else if (nodeHits.length) {
      result.push({ ...cluster, nodes: nodeHits })
    }
  }
  return result
}

function matchNode(
  node: NodeInfo,
  term: string,
  typeKeywords: Record<string, string[]>,
) {
  const typeKeys = typeKeywords[node.type || ''] || []
  return (node.name || '').toLowerCase().includes(term)
    || (node.host || '').toLowerCase().includes(term)
    || `${node.host}:${node.port}`.toLowerCase().includes(term)
    || (node.type || '').toLowerCase().includes(term)
    || typeKeys.some(label => label.toLowerCase().includes(term))
}
