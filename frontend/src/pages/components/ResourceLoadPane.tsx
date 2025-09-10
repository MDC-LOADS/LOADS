import React from 'react'
import { Card, Col, Row, Statistic, Space, Switch, Typography } from 'antd'
import { getText } from '../../api/client'
import ReactECharts from 'echarts-for-react'

function parseMetrics(text: string) {
  const map: Record<string, number> = {}
  const lines = text.split('\n')
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue
    // metric{labels} value or metric value
    const i = line.lastIndexOf(' ')
    if (i > 0) {
      const namePart = line.slice(0, i)
      const valStr = line.slice(i + 1)
      const name = namePart.split('{')[0]
      const val = parseFloat(valStr)
      if (!isNaN(val)) map[name] = val
    }
  }
  return map
}

export default function ResourceLoadPane({ nodeId }: { nodeId: string }) {
  const [auto, setAuto] = React.useState(true)
  const [seriesCPU, setSeriesCPU] = React.useState<[number, number][]>([])
  const [seriesMem, setSeriesMem] = React.useState<[number, number][]>([])
  const [snapshot, setSnapshot] = React.useState({
    memUsed: 0,
    memMax: 0,
    sysCpu: 0,
    procCpu: 0,
  })

  const fetchMetrics = React.useCallback(async () => {
    try {
      const txt = await getText(`/api/metrics?q=jvm_memory_used_bytes,jvm_memory_max_bytes,system_cpu_usage,process_cpu_usage,jvm_gc_pause_seconds_count,jvm_gc_pause_seconds_sum,jvm_threads_live_threads&nodeId=${encodeURIComponent(nodeId)}`)
      const m = parseMetrics(txt)
      const memUsed = m['jvm_memory_used_bytes'] || 0
      const memMax = m['jvm_memory_max_bytes'] || 0
      const sysCpu = (m['system_cpu_usage'] || 0) * 100
      const procCpu = (m['process_cpu_usage'] || 0) * 100
      const now = Date.now()
      setSnapshot({ memUsed, memMax, sysCpu, procCpu })
      setSeriesCPU(prev => [...prev, [now, sysCpu]].slice(-60))
      setSeriesMem(prev => [...prev, [now, memMax ? (memUsed / memMax) * 100 : 0]].slice(-60))
    } catch {
      // ignore
    }
  }, [nodeId])

  React.useEffect(() => { fetchMetrics() }, [fetchMetrics])
  React.useEffect(() => {
    if (!auto) return
    const t = window.setInterval(fetchMetrics, 5000)
    return () => window.clearInterval(t)
  }, [auto, fetchMetrics])

  const cpuOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '系统CPU', data: seriesCPU, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }

  const memOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '内存使用率', data: seriesMem, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }

  const memPercent = snapshot.memMax ? (snapshot.memUsed / snapshot.memMax) * 100 : 0
  const memColor = memPercent > 80 ? '#ff4d4f' : memPercent > 60 ? '#faad14' : '#52c41a'
  const sysCpuColor = snapshot.sysCpu > 80 ? '#ff4d4f' : snapshot.sysCpu > 60 ? '#faad14' : '#52c41a'
  const procCpuColor = snapshot.procCpu > 80 ? '#ff4d4f' : snapshot.procCpu > 60 ? '#faad14' : '#52c41a'

  return (
    <div>
      <Space style={{ marginBottom: 8 }}>
        <Typography.Text type="secondary">自动刷新</Typography.Text>
        <Switch checked={auto} onChange={setAuto} />
      </Space>
      <Row gutter={[12,12]}>
        <Col span={8}><Card><Statistic title="系统 CPU" value={snapshot.sysCpu} precision={1} suffix="%" valueStyle={{ color: sysCpuColor }} /></Card></Col>
        <Col span={8}><Card><Statistic title="进程 CPU" value={snapshot.procCpu} precision={1} suffix="%" valueStyle={{ color: procCpuColor }} /></Card></Col>
        <Col span={8}><Card><Statistic title="内存使用率" value={memPercent} precision={1} suffix="%" valueStyle={{ color: memColor }} /></Card></Col>
      <Col span={12}><Card title="CPU 趋势"><ReactECharts option={cpuOption} style={{ height: 220 }} /></Card></Col>
      <Col span={12}><Card title="内存趋势"><ReactECharts option={memOption} style={{ height: 220 }} /></Card></Col>
        <Col span={24}>
          <Card title="导出最近 5 分钟趋势">
            <Space>
              <a onClick={() => exportCsv('cpu_recent.csv', ['ts','system_cpu'], seriesCPU)}>导出 CPU</a>
              <a onClick={() => exportCsv('memory_recent.csv', ['ts','mem_usage_percent'], seriesMem)}>导出 内存</a>
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  )
}

function exportCsv(filename: string, headers: string[], data: [number, number][]) {
  const header = headers.join(',')
  const body = data.map(([ts, v]) => `${ts},${v}`).join('\n')
  const blob = new Blob([header + '\n' + body], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
