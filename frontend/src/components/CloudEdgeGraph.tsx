import React from 'react'
import ReactECharts from 'echarts-for-react'
import { useNodes } from '../context/NodeContext'

type GNode = {
  id: string
  name: string
  category: 'cloud' | 'edge'
  x: number
  y: number
  symbolSize: number
  itemStyle: { color: string; shadowBlur?: number; shadowColor?: string }
  info: string
  symbol?: string
  label?: { color?: string }
}

export default function CloudEdgeGraph() {
  const { nodes, statuses } = useNodes()

  const cloudNodes = nodes.filter(n => n.type === 'cloud')
  const edgeNodes = nodes.filter(n => n.type === 'edge')

  const width = 900
  const height = 520
  const cx = width / 2
  const cy = height / 2
  const rCloud = Math.min(width, height) * 0.22
  const rEdge = Math.min(width, height) * 0.40
  const cloudColor = '#1677ff'
  const edgeColor = '#fa8c16'

  const gnodes: GNode[] = []
  const indexMap: Record<string, number> = {}
  // 读取已拖拽保存的位置
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem('ced-graph-positions') || '{}') } catch { return {} }
  })() as Record<string, { x: number, y: number }>

  for (let i = 0; i < cloudNodes.length; i++) {
    const n = cloudNodes[i]
    const angle = (2 * Math.PI * i) / Math.max(1, cloudNodes.length)
    let x = cx + rCloud * Math.cos(angle)
    let y = cy + rCloud * Math.sin(angle)
    if (saved[n.id]) { x = saved[n.id].x; y = saved[n.id].y }
    const online = !!statuses[n.id]
    const info = `类型: 云\n名称: ${n.name}\n地址: ${n.host}:${n.port}\n状态: ${online ? '在线' : '离线'}`
    indexMap[n.id] = gnodes.length
    gnodes.push({
      id: n.id,
      name: n.name || `${n.host}:${n.port}`,
      category: 'cloud',
      x, y,
      symbolSize: 20,
      itemStyle: online
        ? { color: cloudColor, shadowBlur: 10, shadowColor: 'rgba(22, 119, 255, 0.4)' }
        : { color: cloudColor, shadowBlur: 0, borderColor: '#bfbfbf' as any, borderWidth: 1 as any } as any,
      symbol: online ? 'circle' : 'circle',
      label: { color: online ? '#595959' : '#bfbfbf' },
      info,
    })
  }

  for (let i = 0; i < edgeNodes.length; i++) {
    const n = edgeNodes[i]
    const angle = (2 * Math.PI * i) / Math.max(1, edgeNodes.length)
    let x = cx + rEdge * Math.cos(angle)
    let y = cy + rEdge * Math.sin(angle)
    if (saved[n.id]) { x = saved[n.id].x; y = saved[n.id].y }
    const online = !!statuses[n.id]
    const info = `类型: 边\n名称: ${n.name}\n地址: ${n.host}:${n.port}\n状态: ${online ? '在线' : '离线'}`
    indexMap[n.id] = gnodes.length
    gnodes.push({
      id: n.id,
      name: n.name || `${n.host}:${n.port}`,
      category: 'edge',
      x, y,
      symbolSize: 16,
      itemStyle: online
        ? { color: edgeColor, shadowBlur: 8, shadowColor: 'rgba(250, 140, 22, 0.35)' }
        : { color: edgeColor, shadowBlur: 0, borderColor: '#bfbfbf' as any, borderWidth: 1 as any } as any,
      symbol: online ? 'circle' : 'circle',
      label: { color: online ? '#595959' : '#bfbfbf' },
      info,
    })
  }

  const links: { source: number; target: number }[] = []
  if (cloudNodes.length > 0) {
    // 每个边节点连向最近的云节点（欧式距离）
    for (let i = 0; i < edgeNodes.length; i++) {
      const e = edgeNodes[i]
      const ei = indexMap[e.id]
      let best = { dist: Number.POSITIVE_INFINITY, idx: -1 }
      for (let j = 0; j < cloudNodes.length; j++) {
        const c = cloudNodes[j]
        const cj = indexMap[c.id]
        const dx = (gnodes[ei].x - gnodes[cj].x)
        const dy = (gnodes[ei].y - gnodes[cj].y)
        const d2 = dx*dx + dy*dy
        if (d2 < best.dist) best = { dist: d2, idx: cj }
      }
      if (best.idx >= 0) links.push({ source: ei, target: best.idx })
    }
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
          { name: '云', itemStyle: { color: cloudColor } },
          { name: '边', itemStyle: { color: edgeColor } },
        ],
        links,
        lineStyle: { color: '#bfbfbf', width: 1, curveness: 0.15 },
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
    ],
  }

  if (!nodes.length) {
    return <div className="text-gray-500">暂无节点，请先在“节点信息”或“资源监控”中新增节点。</div>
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
        const savedRaw = localStorage.getItem('ced-graph-positions')
        const map = savedRaw ? JSON.parse(savedRaw) : {}
        map[params.data.id] = { x: params.data.x, y: params.data.y }
        localStorage.setItem('ced-graph-positions', JSON.stringify(map))
      } catch {}
    },
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 8 }}>
        <span onMouseEnter={() => onHighlight('cloud')} onMouseLeave={() => onHighlight(null)} style={{ cursor:'pointer', color: cloudColor, fontWeight: 500 }}>● 云</span>
        <span onMouseEnter={() => onHighlight('edge')} onMouseLeave={() => onHighlight(null)} style={{ cursor:'pointer', color: edgeColor, fontWeight: 500 }}>● 边</span>
      </div>
      <ReactECharts ref={chartRef} option={option} style={{ height }} notMerge onEvents={onEvents} />
    </div>
  )
}
