import React from 'react'
import { API_BASE, getJson, postJson } from '../api/client'

export type NodeInfo = {
  id: string
  clusterId: string
  type: 'cloud' | 'edge' | string
  name: string
  host: string
  port: number
  username: string
  password: string
  promUrl?: string | null
}

export type ClusterInfo = {
  id: string
  name: string
  type: 'cloud' | 'edge' | string
  nodes: NodeInfo[]
}

type NodePayload = {
  name: string
  host: string
  port: number
  username: string
  password: string
  promUrl?: string | null
  type?: string
}

type NodeState = {
  clusters: ClusterInfo[]
  nodes: NodeInfo[]
  selectedClusterId: string | null
  selectedId: string | null
  setSelectedClusterId: (id: string | null) => void
  setSelectedId: (id: string | null, clusterId?: string | null) => void
  selectNode: (clusterId: string | null, nodeId: string | null) => void
  reload: () => Promise<ClusterInfo[]>
  addCluster: (payload: { name: string; type: 'cloud' | 'edge' | string }) => Promise<ClusterInfo>
  updateCluster: (id: string, patch: Partial<Pick<ClusterInfo, 'name'>>) => Promise<void>
  deleteCluster: (id: string) => Promise<void>
  addNode: (clusterId: string, node: NodePayload) => Promise<NodeInfo>
  updateNode: (clusterId: string, nodeId: string, patch: Partial<NodePayload>) => Promise<void>
  deleteNode: (clusterId: string, nodeId: string) => Promise<void>
  reorderClusters: (ids: string[]) => Promise<void>
  reorderNodes: (clusterId: string, ids: string[]) => Promise<void>
  statuses: Record<string, boolean>
  refreshStatuses: () => Promise<void>
}

export const NodeContext = React.createContext<NodeState | null>(null)

function persist(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
}

function ensureClusterId(current: string | null, clusters: ClusterInfo[]): string | null {
  if (current && clusters.some(c => c.id === current)) return current
  return clusters[0]?.id ?? null
}

function ensureNodeId(current: string | null, clusters: ClusterInfo[], clusterId: string | null): string | null {
  if (current && clusters.some(c => c.nodes?.some(n => n.id === current))) return current
  if (clusterId) {
    const cluster = clusters.find(c => c.id === clusterId)
    if (cluster && cluster.nodes.length) return cluster.nodes[0].id
  }
  for (const c of clusters) {
    if (c.nodes.length) return c.nodes[0].id
  }
  return null
}

function normaliseClusters(raw: ClusterInfo[] | undefined | null): ClusterInfo[] {
  return (raw || []).map(c => ({
    ...c,
    type: normaliseType(c.type),
    nodes: (c.nodes || []).map(n => ({
      ...n,
      clusterId: n.clusterId || c.id,
      type: normaliseType(n.type),
    })),
  }))
}

function normaliseType(type: string | null | undefined): 'cloud' | 'edge' | string {
  if (!type) return 'cloud'
  const t = String(type).toLowerCase()
  if (t === 'cloud' || t === 'edge') return t
  return 'cloud'
}

export function NodeProvider({ children }: { children: React.ReactNode }) {
  const [clusters, setClusters] = React.useState<ClusterInfo[]>([])
  const [nodes, setNodes] = React.useState<NodeInfo[]>([])
  const [statuses, setStatuses] = React.useState<Record<string, boolean>>({})
  const [selectedClusterIdRaw, setSelectedClusterIdRaw] = React.useState<string | null>(() => {
    try { return localStorage.getItem('ced-selected-cluster') } catch { return null }
  })
  const [selectedIdRaw, setSelectedIdRaw] = React.useState<string | null>(() => {
    try { return localStorage.getItem('ced-selected-node') } catch { return null }
  })

  const selectNode = React.useCallback((clusterId: string | null, nodeId: string | null) => {
    setSelectedClusterIdRaw(clusterId)
    setSelectedIdRaw(nodeId)
    persist('ced-selected-cluster', clusterId)
    persist('ced-selected-node', nodeId)
  }, [])

  const selectedClusterId = selectedClusterIdRaw
  const selectedId = selectedIdRaw

  const reload = React.useCallback(async () => {
    const data = await getJson<{ clusters: ClusterInfo[] }>(`/api/clusters`)
    const normalized = normaliseClusters(data.clusters)
    setClusters(normalized)
    const flattened = normalized.flatMap(c => c.nodes.map(n => ({ ...n, clusterId: n.clusterId || c.id })))
    setNodes(flattened)
    const clusterId = ensureClusterId(selectedClusterId, normalized)
    const nodeId = ensureNodeId(selectedId, normalized, clusterId)
    selectNode(clusterId, nodeId)
    return normalized
  }, [selectedClusterId, selectedId, selectNode])

  const refreshStatuses = React.useCallback(async () => {
    const res = await getJson<{ statuses: { id: string; online: boolean }[] }>(`/api/nodes/status`)
    const map: Record<string, boolean> = {}
    for (const s of res.statuses || []) map[s.id] = !!s.online
    setStatuses(map)
  }, [])

  const setSelectedClusterId = React.useCallback((id: string | null) => {
    if (!id) {
      selectNode(null, null)
      return
    }
    const cluster = clusters.find(c => c.id === id)
    const nextNode = cluster?.nodes.find(n => n.id === selectedId) || cluster?.nodes[0]?.id || null
    selectNode(id, nextNode)
  }, [clusters, selectNode, selectedId])

  const setSelectedId = React.useCallback((id: string | null, clusterId?: string | null) => {
    let targetClusterId = clusterId
    if (targetClusterId === undefined && id) {
      targetClusterId = nodes.find(n => n.id === id)?.clusterId
    }
    if (targetClusterId === undefined) targetClusterId = selectedClusterId
    selectNode(targetClusterId || null, id)
  }, [nodes, selectNode, selectedClusterId])

  const addCluster = React.useCallback(async (payload: { name: string; type: 'cloud' | 'edge' | string }) => {
    const created = await postJson<ClusterInfo>(`/api/clusters`, payload)
    const latest = await reload()
    const normalized = latest.find(c => c.id === created.id) ?? normaliseClusters([created])[0] ?? created
    selectNode(normalized.id, normalized.nodes?.[0]?.id || null)
    return normalized
  }, [reload, selectNode])

  const updateCluster = React.useCallback(async (id: string, patch: Partial<Pick<ClusterInfo, 'name'>>) => {
    const res = await fetch(`${API_BASE}/api/clusters/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      let msg = '更新集群失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
  }, [reload])

  const deleteCluster = React.useCallback(async (id: string) => {
    const res = await fetch(`${API_BASE}/api/clusters/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      let msg = '删除集群失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
    await refreshStatuses()
  }, [reload, refreshStatuses])

  const addNode = React.useCallback(async (clusterId: string, node: NodePayload) => {
    const cluster = clusters.find(c => c.id === clusterId)
    const type = cluster ? cluster.type : 'cloud'
    const created = await postJson<NodeInfo>(`/api/clusters/${clusterId}/nodes`, { ...node, clusterId, type })
    const latest = await reload()
    await refreshStatuses()
    const updatedCluster = latest.find(c => c.id === clusterId)
    const normalized = updatedCluster?.nodes.find(n => n.id === created.id) ?? { ...created, clusterId, type }
    selectNode(clusterId, normalized.id)
    return normalized
  }, [clusters, reload, refreshStatuses, selectNode])

  const updateNode = React.useCallback(async (clusterId: string, nodeId: string, patch: Partial<NodePayload>) => {
    const filteredPatch = { ...patch }
    delete (filteredPatch as any).type
    const res = await fetch(`${API_BASE}/api/clusters/${clusterId}/nodes/${nodeId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(filteredPatch),
    })
    if (!res.ok) {
      let msg = '更新节点失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
    await refreshStatuses()
  }, [reload, refreshStatuses])

  const deleteNode = React.useCallback(async (clusterId: string, nodeId: string) => {
    const res = await fetch(`${API_BASE}/api/clusters/${clusterId}/nodes/${nodeId}`, { method: 'DELETE' })
    if (!res.ok) {
      let msg = '删除节点失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
    await refreshStatuses()
  }, [reload, refreshStatuses])

  const reorderClusters = React.useCallback(async (ids: string[]) => {
    await postJson(`/api/clusters/reorder`, ids)
    await reload()
  }, [reload])

  const reorderNodes = React.useCallback(async (clusterId: string, ids: string[]) => {
    await postJson(`/api/clusters/${clusterId}/nodes/reorder`, ids)
    await reload()
  }, [reload])

  React.useEffect(() => {
    reload()
    refreshStatuses()
    const t = window.setInterval(refreshStatuses, 30000)
    return () => window.clearInterval(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const value: NodeState = {
    clusters,
    nodes,
    selectedClusterId,
    selectedId,
    setSelectedClusterId,
    setSelectedId,
    selectNode,
    reload,
    addCluster,
    updateCluster,
    deleteCluster,
    addNode,
    updateNode,
    deleteNode,
    reorderClusters,
    reorderNodes,
    statuses,
    refreshStatuses,
  }

  return <NodeContext.Provider value={value}>{children}</NodeContext.Provider>
}

export function useNodes() {
  const ctx = React.useContext(NodeContext)
  if (!ctx) throw new Error('NodeContext not provided')
  return ctx
}
