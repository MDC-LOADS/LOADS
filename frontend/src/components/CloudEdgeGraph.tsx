import React from 'react'
import ReactECharts from 'echarts-for-react'
import { useNodes } from '../context/NodeContext'
import { Card, Typography } from 'antd'
import { useI18n } from '../context/LangContext'

export default function CloudEdgeGraph() {
  const { clusters, statuses } = useNodes()
  const { t } = useI18n()
  const cloudClusters = React.useMemo(
    () => clusters.filter(c => (c.type || '').toLowerCase() === 'cloud'),
    [clusters],
  )
  const edgeClusters = React.useMemo(
    () => clusters.filter(c => (c.type || '').toLowerCase() === 'edge'),
    [clusters],
  )
  const hasClusters = cloudClusters.length + edgeClusters.length > 0

  const width = 900
  const height = 520
  const cx = width / 2
  const cy = height / 2
  const rCloud = Math.min(width, height) * 0.22
  const rEdge = Math.min(width, height) * 0.40
  const cloudColor = '#1677ff'
  const edgeColor = '#fa8c16'

  type GraphNode = {
    id: string
    name: string
    category: 'cloud' | 'edge'
    x: number
    y: number
    symbolSize: number
    itemStyle: { color: string; shadowBlur?: number; shadowColor?: string; borderColor?: string; borderWidth?: number }
    label?: { color?: string }
    info: string
  }

  const gnodes: GraphNode[] = []
  const indexMap: Record<string, number> = {}
  // 读取已拖拽保存的位置
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem('ced-graph-cluster-positions') || '{}') } catch { return {} }
  })() as Record<string, { x: number, y: number }>

  const clusterTooltip = (cluster: typeof clusters[number]) => {
    const onlineNodes = cluster.nodes.filter(n => statuses[n.id]).length
    const nodeLines = cluster.nodes.length
      ? cluster.nodes
          .map(n => {
            const online = statuses[n.id]
            const badge = online ? '🟢' : '⚪️'
            const label = n.name || `${n.host}:${n.port}`
            return `${badge} ${label}`
          })
          .join('<br/>')
      : `<span style="color:rgba(255,255,255,0.7)">${t('暂无节点', 'No nodes')}</span>`
    return [
      `<strong>${cluster.name || t('未命名集群', 'Unnamed cluster')}</strong>`,
      `${t('类型', 'Type')}：${cluster.type === 'edge' ? t('边集群', 'Edge cluster') : t('云集群', 'Cloud cluster')}`,
      `${t('节点数量', 'Node count')}：${cluster.nodes.length}${cluster.nodes.length ? `（${t('在线 {count}', 'Online {count}').replace('{count}', String(onlineNodes))}）` : ''}`,
      '',
      `<u>${t('节点列表', 'Node list')}</u>`,
      nodeLines,
    ].join('<br/>')
  }

  for (let i = 0; i < cloudClusters.length; i++) {
    const cluster = cloudClusters[i]
    const angle = (2 * Math.PI * i) / Math.max(1, cloudClusters.length)
    let x = cx + rCloud * Math.cos(angle)
    let y = cy + rCloud * Math.sin(angle)
    if (saved[cluster.id]) { x = saved[cluster.id].x; y = saved[cluster.id].y }
    const totalNodes = cluster.nodes.length
    const onlineNodes = cluster.nodes.filter(n => statuses[n.id]).length
    const onlineRatio = totalNodes ? onlineNodes / totalNodes : 0
    const symbolSize = 28 + totalNodes * 2
    const info = clusterTooltip(cluster)
    indexMap[cluster.id] = gnodes.length
    gnodes.push({
      id: cluster.id,
      name: cluster.name || t('云集群 {index}', 'Cloud cluster {index}').replace('{index}', String(i + 1)),
      category: 'cloud',
      x, y,
      symbolSize: Math.min(48, symbolSize),
      itemStyle: onlineRatio
        ? {
            color: cloudColor,
            shadowBlur: 16,
            shadowColor: `rgba(22, 119, 255, ${0.25 + onlineRatio * 0.45})`,
          }
        : {
            color: '#aac8ff',
            shadowBlur: 4,
            shadowColor: 'rgba(170, 200, 255, 0.4)',
            borderColor: '#d9e8ff',
            borderWidth: 1,
          },
      label: { color: onlineRatio ? '#344767' : '#bfbfbf' },
      info,
    })
  }

  for (let i = 0; i < edgeClusters.length; i++) {
    const cluster = edgeClusters[i]
    const angle = (2 * Math.PI * i) / Math.max(1, edgeClusters.length)
    let x = cx + rEdge * Math.cos(angle)
    let y = cy + rEdge * Math.sin(angle)
    if (saved[cluster.id]) { x = saved[cluster.id].x; y = saved[cluster.id].y }
    const totalNodes = cluster.nodes.length
    const onlineNodes = cluster.nodes.filter(n => statuses[n.id]).length
    const onlineRatio = totalNodes ? onlineNodes / totalNodes : 0
    const symbolSize = 24 + totalNodes * 1.8
    const info = clusterTooltip(cluster)
    indexMap[cluster.id] = gnodes.length
    gnodes.push({
      id: cluster.id,
      name: cluster.name || t('边集群 {index}', 'Edge cluster {index}').replace('{index}', String(i + 1)),
      category: 'edge',
      x, y,
      symbolSize: Math.min(44, symbolSize),
      itemStyle: onlineRatio
        ? {
            color: edgeColor,
            shadowBlur: 14,
            shadowColor: `rgba(250, 140, 22, ${0.25 + onlineRatio * 0.45})`,
          }
        : {
            color: '#ffd8a6',
            shadowBlur: 4,
            shadowColor: 'rgba(255, 216, 166, 0.45)',
            borderColor: '#ffe7c4',
            borderWidth: 1,
          },
      label: { color: onlineRatio ? '#513015' : '#cda57d' },
      info,
    })
  }

  const links: { source: number; target: number }[] = []
  if (cloudClusters.length > 0) {
    for (let i = 0; i < edgeClusters.length; i++) {
      const cluster = edgeClusters[i]
      const ei = indexMap[cluster.id]
      let nearest = { dist: Number.POSITIVE_INFINITY, idx: -1 }
      for (let j = 0; j < cloudClusters.length; j++) {
        const target = cloudClusters[j]
        const cj = indexMap[target.id]
        const dx = (gnodes[ei].x - gnodes[cj].x)
        const dy = (gnodes[ei].y - gnodes[cj].y)
        const d2 = dx*dx + dy*dy
        if (d2 < nearest.dist) nearest = { dist: d2, idx: cj }
      }
      if (nearest.idx >= 0) links.push({ source: ei, target: nearest.idx })
    }
  }

  if (!hasClusters) {
    return (
      <Card style={{ border: 'none', background: 'rgba(248,250,255,0.9)', textAlign: 'center' }}>
        <Typography.Text type="secondary">
          {t('暂无集群数据，请先在“节点信息”页接入云 / 边节点。', 'No cluster data yet. Please connect cloud/edge nodes in Node Info first.')}
        </Typography.Text>
      </Card>
    )
  }

  const option: echarts.EChartsOption = {
    animationDuration: 800,
    tooltip: {
      trigger: 'item',
      formatter: (params: any) => {
        if (params.data && params.data.info) {
          return params.data.info.replace(/\n/g, '<br/>')
        }
        return params.name || ''
      },
      backgroundColor: 'rgba(0,0,0,0.75)',
      borderWidth: 0,
      textStyle: { color: '#fff' },
    },
    // 仅使用自定义左上角图例，这里隐藏内置 legend
    legend: [],
    series: [
      {
        type: 'graph',
        coordinateSystem: null,
        layout: 'none',
        roam: true,
        zoom: 1,
        draggable: true,
        label: { show: true, position: 'right', color: '#595959', fontSize: 12 },
        data: gnodes.map(n => ({ ...n, category: n.category === 'cloud' ? 0 : 1, draggable: true })),
        categories: [
          { name: t('云集群', 'Cloud cluster'), itemStyle: { color: cloudColor } },
          { name: t('边集群', 'Edge cluster'), itemStyle: { color: edgeColor } },
        ],
        links,
        lineStyle: { color: 'rgba(22, 119, 255, 0.25)', width: 1.2, curveness: 0.16 },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: 8,
        // 只高亮节点本身，不联动边
        emphasis: { focus: 'none', lineStyle: { width: 1.5 } },
      },
    ],
    graphic: [
      // 背景两层虚线圆环，更美观
      { type: 'circle', shape: { cx, cy, r: rCloud }, style: { stroke: '#bae0ff', fill: 'none', lineDash: [5, 5] } },
      { type: 'circle', shape: { cx, cy, r: rEdge }, style: { stroke: '#ffd591', fill: 'none', lineDash: [6, 6] } },
      {
        type: 'text',
        style: {
          text: t('云集群', 'Cloud cluster'),
          x: cx - 38,
          y: cy - rCloud - 32,
          fill: 'rgba(22, 119, 255, 0.8)',
          fontSize: 14,
        },
      },
      {
        type: 'text',
        style: {
          text: t('边集群', 'Edge cluster'),
          x: cx - 38,
          y: cy - rEdge - 36,
          fill: 'rgba(250, 140, 22, 0.78)',
          fontSize: 14,
        },
      },
    ],
  }

  // 自定义图例 hover 高亮控制
  const chartRef = React.useRef<any>(null)
  const onHighlight = (cat: 'cloud'|'edge'|null) => {
    const inst = chartRef.current?.getEchartsInstance?.()
    if (!inst) return
    // 先降调所有
    inst.dispatchAction({ type: 'downplay', seriesIndex: 0 })
    if (!cat) return
    gnodes.forEach((n, idx) => {
      if (n.category === cat) inst.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: idx })
    })
  }

  const onEvents = {
    // 结束拖拽时保存节点位置
    dragend: (params: any) => {
      try {
        const savedRaw = localStorage.getItem('ced-graph-cluster-positions')
        const map = savedRaw ? JSON.parse(savedRaw) : {}
        map[params.data.id] = { x: params.data.x, y: params.data.y }
        localStorage.setItem('ced-graph-cluster-positions', JSON.stringify(map))
      } catch {}
    },
  }

  return (
    <div className="coexec-graph-wrapper">
      <div className="coexec-graph-legend">
        <span
          onMouseEnter={() => onHighlight('cloud')}
          onMouseLeave={() => onHighlight(null)}
          style={{ color: cloudColor }}
        >
          {t('云集群 · {count}', 'Cloud clusters · {count}').replace('{count}', String(cloudClusters.length))}
        </span>
        <span
          onMouseEnter={() => onHighlight('edge')}
          onMouseLeave={() => onHighlight(null)}
          style={{ color: edgeColor }}
        >
          {t('边集群 · {count}', 'Edge clusters · {count}').replace('{count}', String(edgeClusters.length))}
        </span>
      </div>
      <ReactECharts ref={chartRef} option={option} style={{ height }} notMerge onEvents={onEvents} />
    </div>
  )
}
