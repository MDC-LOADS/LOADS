import React from 'react'
import { getJson, postJson } from '../api/client'

export type NodeInfo = { id: string; type: 'cloud'|'edge'|string; name: string; host: string; port: number; username: string; password: string }

type NodeState = {
  nodes: NodeInfo[]
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  reload: () => Promise<void>
  addNode: (n: Omit<NodeInfo,'id'>) => Promise<NodeInfo>
  statuses: Record<string, boolean>
  refreshStatuses: () => Promise<void>
  reorder: (ids: string[], typeChanges?: Record<string,string>) => Promise<void>
  deleteNode: (id: string) => Promise<void>
  updateNode: (id: string, patch: Partial<Omit<NodeInfo,'id'>>) => Promise<void>
}

export const NodeContext = React.createContext<NodeState | null>(null)

export function NodeProvider({ children }: { children: React.ReactNode }) {
  const [nodes, setNodes] = React.useState<NodeInfo[]>([])
  const [statuses, setStatuses] = React.useState<Record<string, boolean>>({})
  const [selectedId, setSelectedIdBase] = React.useState<string | null>(() => {
    try { return localStorage.getItem('ced-selected-node') } catch { return null }
  })

  const setSelectedId = (id: string | null) => {
    setSelectedIdBase(id)
    try { if (id) localStorage.setItem('ced-selected-node', id); else localStorage.removeItem('ced-selected-node') } catch {}
  }

  const reload = async () => {
    const data = await getJson<{nodes: NodeInfo[]}>(`/api/nodes`)
    setNodes(data.nodes || [])
  }

  const addNode = async (n: Omit<NodeInfo,'id'>) => {
    const created = await postJson<NodeInfo>(`/api/nodes`, n)
    await reload()
    return created
  }

  const refreshStatuses = async () => {
    const res = await getJson<{statuses: {id: string; online: boolean}[]}>(`/api/nodes/status`)
    const map: Record<string, boolean> = {}
    for (const s of res.statuses || []) map[s.id] = !!s.online
    setStatuses(map)
  }

  const reorder = async (ids: string[], typeChanges?: Record<string,string>) => {
    await postJson(`/api/nodes/reorder`, { ids, typeChanges })
    await reload()
  }

  const deleteNode = async (id: string) => {
    const res = await fetch(`/api/nodes/${id}`, {
      method: 'DELETE',
      headers: { ...getHeaders() },
    })
    if (!res.ok) {
      let msg = '删除失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
    await refreshStatuses()
    setSelectedIdBase(prev => (prev === id ? null : prev))
  }

  function getHeaders() { return {} as any }

  const updateNode = async (id: string, patch: Partial<Omit<NodeInfo,'id'>>) => {
    const res = await fetch(`/api/nodes/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getHeaders() },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      let msg = '更新失败'
      try { const t = await res.text(); if (t) msg = t } catch {}
      throw new Error(msg)
    }
    await reload()
    await refreshStatuses()
  }

  React.useEffect(() => { reload(); refreshStatuses(); const t = setInterval(refreshStatuses, 30000); return () => clearInterval(t) }, [])

  const value: NodeState = { nodes, selectedId, setSelectedId, reload, addNode, statuses, refreshStatuses, reorder, deleteNode, updateNode }
  return <NodeContext.Provider value={value}>{children}</NodeContext.Provider>
}

export function useNodes() {
  const ctx = React.useContext(NodeContext)
  if (!ctx) throw new Error('NodeContext not provided')
  return ctx
}
