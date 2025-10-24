import React from 'react'
import { Card, Col, Row, Statistic, Space, Switch, Typography, Divider, Badge, Button, Modal, Checkbox } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useNodes } from '../../context/NodeContext'
import { getText } from '../../api/client'
import { useI18n } from '../../context/LangContext'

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

// Parse Prometheus exposition into detailed triplets
function parsePromDetailed(text: string) {
  type Item = { name: string; labels: Record<string, string>; value: number }
  const items: Item[] = []
  const seen = new Set<string>()
  const lines = text.split('\n')
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue
    const i = line.lastIndexOf(' ')
    if (i <= 0) continue
    const namePart = line.slice(0, i)
    const valStr = line.slice(i + 1)
    const value = parseFloat(valStr)
    if (isNaN(value)) continue
    const braceL = namePart.indexOf('{')
    if (braceL < 0) {
      const name = namePart
      const key = `${name}|`
      if (seen.has(key)) continue
      seen.add(key)
      items.push({ name, labels: {}, value })
    } else {
      const name = namePart.slice(0, braceL)
      const labelStr = namePart.slice(braceL + 1, namePart.lastIndexOf('}'))
      const labels: Record<string, string> = {}
      for (const kv of labelStr.split(',')) {
        const eq = kv.indexOf('=')
        if (eq > 0) {
          const k = kv.slice(0, eq).trim()
          let v = kv.slice(eq + 1).trim()
          if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1)
          labels[k] = v
        }
      }
      const labelKey = Object.keys(labels).sort().map(k => `${k}=${labels[k]}`).join(',')
      const key = `${name}|${labelKey}`
      if (seen.has(key)) continue
      seen.add(key)
      items.push({ name, labels, value })
    }
  }
  return items
}

export type ResourceQuickSummary = {
  sysCpu: number
  procCpu: number
  memPercent: number
  writePps: number
  netRxBps: number
  netTxBps: number
  connections: number
  metricsOk: boolean | null
  timestamp: number
}

function createEmptyDnStats() {
  return {
    writePps: 0,
    thriftConn: {} as Record<string, number>,
    thriftActiveThreads: {} as Record<string, number>,
    clientActive: {} as Record<string, number>,
    clientIdle: {} as Record<string, number>,
    files: {} as Record<string, number>,
    writePpsByDB: {} as Record<string, number>,
    writePpsByRegion: {} as Record<string, number>,
    memBreakdown: {} as Record<string, number>,
    schemaRegionMem: {} as Record<string, number>,
    scanStageAvg: {} as Record<string, number>,
    gcPauseAvg: 0,
    jvmThreadsLive: 0,
    sysCpuCores: 0,
    sysCpuLoad: 0,
    sysMemPercent: 0,
    swapUsed: 0,
    swapTotal: 0,
    procMem: { max: 0, total: 0, free: 0 } as { max: number, total: number, free: number },
    diskSpace: { used: 0, total: 0, available: 0 } as { used: number, total: number, available: number },
    threadPool: {
      active: {} as Record<string, number>,
      core: {} as Record<string, number>,
      largest: {} as Record<string, number>,
      waiting: {} as Record<string, number>,
      doneRate: {} as Record<string, number>,
    },
    logEventsPerMin: {} as Record<string, number>,
    diskIoBusy: {} as Record<string, number>,
    diskIoOpsRate: {} as Record<string, number>,
    diskIoSizeRate: {} as Record<string, number>,
    procIo: { bytesRate: 0, opsRate: 0 } as { bytesRate: number, opsRate: number },
    net: { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 } as { rxBps: number, txBps: number, rxPps: number, txPps: number },
    connections: 0,
  }
}
type DnStatsState = ReturnType<typeof createEmptyDnStats>

export default function ResourceLoadPane({
  nodeId,
  onSummaryUpdate,
}: {
  nodeId: string
  onSummaryUpdate?: (summary: ResourceQuickSummary | null) => void
}) {
  type CardKey =
    | 'sysCpuStat' | 'procCpuStat' | 'memUsageStat' | 'cpuTrend' | 'memTrend'
    | 'writePpsStat' | 'writePpsTrend' | 'writePpsByDB' | 'writePpsByRegion'
    | 'memBreakdown' | 'schemaRegionMem'
    | 'scanAvgReadChunk' | 'scanAvgInitReader' | 'scanAvgConstructReader'
    | 'gcPauseAvg' | 'jvmThreadsLive'
    | 'thriftConn' | 'clientPool' | 'fileCounts'
    // System Engine
    | 'sysCpuCores' | 'sysMemTrend'
    | 'swapStat' | 'procMemStat' | 'diskSpaceStat'
    | 'threadPoolOverview' | 'logEventsRate'
    | 'diskIoBusyTop' | 'diskIoOpsRateTop' | 'diskIoSizeRateTop' | 'diskBusyTrend'
    | 'procIoRates' | 'netThroughput' | 'netPackets' | 'connections'
    | 'netThroughputTrend' | 'procIoTrend' | 'connectionsTrend';

  const { nodes } = useNodes()
  const { t } = useI18n()

  const catalog = React.useMemo<{ group: string; items: { key: CardKey; label: string }[] }[]>(() => ([
    { group: t('基础/系统', 'Basics / system'), items: [
      { key: 'sysCpuStat', label: t('系统 CPU', 'System CPU') },
      { key: 'procCpuStat', label: t('进程 CPU', 'Process CPU') },
      { key: 'memUsageStat', label: t('内存使用率', 'Memory usage') },
      { key: 'cpuTrend', label: t('CPU 趋势', 'CPU trend') },
      { key: 'memTrend', label: t('内存趋势', 'Memory trend') },
    ]},
    { group: t('吞吐与写入', 'Throughput & write'), items: [
      { key: 'writePpsStat', label: t('写点数/秒 (总)', 'Write points/s (total)') },
      { key: 'writePpsTrend', label: t('写点数/秒 趋势', 'Write points/s trend') },
      { key: 'writePpsByDB', label: t('写点数/秒（按库）', 'Write points/s (by DB)') },
      { key: 'writePpsByRegion', label: t('写点数/秒（按库-Region）', 'Write points/s (by DB-region)') },
    ]},
    { group: t('内存与缓存', 'Memory & cache'), items: [
      { key: 'memBreakdown', label: t('内存明细 (mem{name})', 'Memory breakdown (mem{name})') },
      { key: 'schemaRegionMem', label: t('SchemaRegion 内存', 'SchemaRegion memory') },
    ]},
    { group: t('查询扫描阶段（高级）', 'Query scan phase (advanced)'), items: [
      { key: 'scanAvgReadChunk', label: t('stage=read_chunk 平均耗时', 'stage=read_chunk avg duration') },
      { key: 'scanAvgInitReader', label: t('stage=init_chunk_reader 平均耗时', 'stage=init_chunk_reader avg duration') },
      { key: 'scanAvgConstructReader', label: t('stage=construct_chunk_reader 平均耗时', 'stage=construct_chunk_reader avg duration') },
    ]},
    { group: t('JVM 与系统', 'JVM & system'), items: [
      { key: 'gcPauseAvg', label: t('GC 平均暂停(秒)', 'GC avg pause (s)') },
      { key: 'jvmThreadsLive', label: t('JVM 线程数', 'JVM live threads') },
    ]},
    { group: t('扩展', 'Extras'), items: [
      { key: 'thriftConn', label: t('Thrift 连接数', 'Thrift connections') },
      { key: 'clientPool', label: t('客户端池 活跃/空闲', 'Client pool active/idle') },
      { key: 'fileCounts', label: t('文件数量', 'File counts') },
    ]},
    { group: t('系统引擎', 'System engine'), items: [
      { key: 'sysCpuCores', label: t('CPU 核心数', 'CPU cores') },
      { key: 'sysMemTrend', label: t('系统内存趋势', 'System memory trend') },
      { key: 'swapStat', label: t('Swap 使用', 'Swap usage') },
      { key: 'procMemStat', label: t('进程内存', 'Process memory') },
      { key: 'diskSpaceStat', label: t('磁盘空间', 'Disk space') },
      { key: 'threadPoolOverview', label: t('线程池状态', 'Thread pool overview') },
      { key: 'logEventsRate', label: t('日志事件/分钟', 'Log events/min') },
      { key: 'diskIoBusyTop', label: t('磁盘忙碌率 Top', 'Disk busy rate top') },
      { key: 'diskIoOpsRateTop', label: t('磁盘 IOPS Top', 'Disk IOPS top') },
      { key: 'diskIoSizeRateTop', label: t('磁盘吞吐 Top', 'Disk throughput top') },
      { key: 'diskBusyTrend', label: t('磁盘忙碌率趋势(平均)', 'Disk busy trend (avg)') },
      { key: 'procIoRates', label: t('进程 IO 速率', 'Process IO rate') },
      { key: 'netThroughput', label: t('网络吞吐', 'Network throughput') },
      { key: 'netThroughputTrend', label: t('网络吞吐趋势', 'Network throughput trend') },
      { key: 'netPackets', label: t('网络包速率', 'Network packets rate') },
      { key: 'connections', label: t('连接数', 'Connections') },
      { key: 'connectionsTrend', label: t('连接数趋势', 'Connections trend') },
      { key: 'procIoTrend', label: t('进程 IO 趋势', 'Process IO trend') },
    ]},
  ]), [t])

  const defaultKeys: CardKey[] = ['sysCpuStat','procCpuStat','memUsageStat','cpuTrend','memTrend','writePpsStat','writePpsTrend']
  const [selectedKeys, setSelectedKeys] = React.useState<CardKey[]>(defaultKeys)
  const [cfgOpen, setCfgOpen] = React.useState(false)
  const [auto, setAuto] = React.useState(true)
  const [seriesCPU, setSeriesCPU] = React.useState<[number, number][]>([])
  const [seriesMem, setSeriesMem] = React.useState<[number, number][]>([])
  const [seriesWritePps, setSeriesWritePps] = React.useState<[number, number][]>([])
  const [seriesSysMem, setSeriesSysMem] = React.useState<[number, number][]>([])
  const [seriesSysLoad, setSeriesSysLoad] = React.useState<[number, number][]>([])
  const [seriesDiskBusyAvg, setSeriesDiskBusyAvg] = React.useState<[number, number][]>([])
  const [seriesNetRx, setSeriesNetRx] = React.useState<[number, number][]>([])
  const [seriesNetTx, setSeriesNetTx] = React.useState<[number, number][]>([])
  const [seriesProcBytes, setSeriesProcBytes] = React.useState<[number, number][]>([])
  const [seriesProcOps, setSeriesProcOps] = React.useState<[number, number][]>([])
  const [seriesConnections, setSeriesConnections] = React.useState<[number, number][]>([])
  const [metricsOk, setMetricsOk] = React.useState<boolean | null>(null)
  const [lastError, setLastError] = React.useState<string | null>(null)
  const [snapshot, setSnapshot] = React.useState({
    memUsed: 0,
    memMax: 0,
    sysCpu: 0,
    procCpu: 0,
  })
  const [dnStats, setDnStats] = React.useState<DnStatsState>(createEmptyDnStats)

  const prevRef = React.useRef<{
    ts: number;
    quantityTotal: number;
    quantityByDB: Record<string, number>;
    quantityByRegion: Record<string, number>;
    gcSum: number; gcCnt: number;
    scanSum: Record<string, number>;
    scanCnt: Record<string, number>;
    // system engine counters for delta rates
    logback: Record<string, number>;
    diskIoSize: Record<string, number>;
    diskIoOps: Record<string, number>;
    processIoSize: number;
    processIoOps: number;
    rxBytes: Record<string, number>;
    txBytes: Record<string, number>;
    rxPkts: Record<string, number>;
    txPkts: Record<string, number>;
  } | null>(null)

  // load persisted selection for node
  const monitoredNode = React.useMemo(() => nodes.find(n => n.id === nodeId) || null, [nodes, nodeId])
  const promEndpoint = React.useMemo(() => monitoredNode?.promUrl?.trim() || null, [monitoredNode])
  const fallbackEndpoint = React.useMemo(() => {
    if (!monitoredNode) return 'http://127.0.0.1:9500/metrics'
    const host = monitoredNode.host || '127.0.0.1'
    return `http://${host}:9500/metrics`
  }, [monitoredNode])

  React.useEffect(() => {
    let aborted = false
    ;(async () => {
      try {
        const res = await fetch(`/api/resource-cards?nodeId=${encodeURIComponent(nodeId)}`)
        if (!res.ok) throw new Error(await res.text())
        const j = await res.json()
        const keys = (j.keys || []) as CardKey[]
        if (!aborted) setSelectedKeys(keys.length ? keys : defaultKeys)
      } catch {
        if (!aborted) setSelectedKeys(defaultKeys)
      }
    })()
    return () => { aborted = true }
  }, [nodeId])

  const fetchMetrics = React.useCallback(async () => {
    const resetSummary = (status: boolean | null, errMsg: string | null) => {
      setSnapshot({ memUsed: 0, memMax: 0, sysCpu: 0, procCpu: 0 })
      setSeriesCPU([])
      setSeriesMem([])
      setSeriesWritePps([])
      setSeriesSysMem([])
      setSeriesSysLoad([])
      setSeriesDiskBusyAvg([])
      setSeriesNetRx([])
      setSeriesNetTx([])
      setSeriesProcBytes([])
      setSeriesProcOps([])
      setSeriesConnections([])
      setDnStats(createEmptyDnStats())
      setMetricsOk(status)
      setLastError(errMsg)
      onSummaryUpdate?.({
        sysCpu: 0,
        procCpu: 0,
        memPercent: 0,
        writePps: 0,
        netRxBps: 0,
        netTxBps: 0,
        connections: 0,
        metricsOk: status,
        timestamp: Date.now(),
      })
    }

    try {
      const tried: string[] = []
      const endpoints = Array.from(new Set([promEndpoint, fallbackEndpoint].filter(Boolean))) as string[]
      let txt: string | null = null
      let lastErr: string | null = null
      for (const endpoint of endpoints) {
        if (!endpoint) continue
        tried.push(endpoint)
        try {
          const resp = await fetch(endpoint, { headers: { Accept: 'text/plain' } })
          if (!resp.ok) {
            lastErr = await resp.text()
            continue
          }
          txt = await resp.text()
          break
        } catch (e: any) {
          lastErr = e?.message || 'fetch failed'
        }
      }
      if (!txt) {
        try {
          const fallbackMetrics = [
            'sys_cpu_load',
            'process_cpu_load',
            'sys_total_physical_memory_size',
            'sys_free_physical_memory_size',
            'jvm_memory_used_bytes',
            'jvm_memory_max_bytes',
            'quantity_total',
            'thrift_connections',
            'thrift_active_threads',
            'client_manager',
            'file_count',
            'file_global_count',
            'mem',
            'schema_region',
            'jvm_gc_pause_seconds_sum',
            'jvm_gc_pause_seconds_count',
            'series_scan_cost_seconds_sum',
            'series_scan_cost_seconds_count',
            'jvm_threads_live_threads',
            'sys_cpu_cores',
            'sys_total_swap_space_size',
            'sys_free_swap_space_size',
            'process_total_mem',
            'process_free_mem',
            'process_max_mem',
            'sys_disk_total_space',
            'sys_disk_free_space',
            'sys_disk_available_space',
            'thread_pool_active_thread_count',
            'thread_pool_core_size',
            'thread_pool_largest_pool_size',
            'thread_pool_waiting_task_count',
            'logback_events_total',
            'disk_io_busy_percentage',
            'disk_io_size',
            'disk_io_ops',
            'process_io_size',
            'process_io_ops',
            'received_bytes',
            'transmitted_bytes',
            'received_packets',
            'transmitted_packets',
            'connection_num',
          ]
          const query = `/api/metrics?q=${encodeURIComponent(fallbackMetrics.join(','))}&nodeId=${encodeURIComponent(nodeId)}`
          txt = await getText(query)
        } catch (err: any) {
          lastErr = err?.message || String(err)
        }
      }
      if (!txt) {
        const baseMsg = t('无法从 Prometheus 获取数据', 'Failed to fetch Prometheus metrics')
        const detail = tried.length ? ` ${t('尝试', 'Tried')}: ${tried.join(', ')}` : ''
        const errDetail = lastErr ? ` (${lastErr})` : ''
        resetSummary(false, `${baseMsg}${detail}${errDetail}`)
        return
      }
      const m = parseMetrics(txt)
      const items = parsePromDetailed(txt)
      const memUsed = m['jvm_memory_used_bytes'] || 0
      const memMax = m['jvm_memory_max_bytes'] || 0
      const sysCpu = (m['sys_cpu_load'] || 0)
      const procCpu = (m['process_cpu_load'] || 0) * 100
      const now = Date.now()
      setSnapshot({ memUsed, memMax, sysCpu, procCpu })
      setSeriesCPU(prev => [...prev, [now, sysCpu]].slice(-60))
      setSeriesMem(prev => [...prev, [now, memMax ? (memUsed / memMax) * 100 : 0]].slice(-60))

      // IoTDB DataNode metrics
      let quantitySum = 0
      const quantityByDB: Record<string, number> = {}
      const quantityByRegion: Record<string, number> = {}
      const thriftConn: Record<string, number> = {}
      const thriftActiveThreads: Record<string, number> = {}
      const clientActive: Record<string, number> = {}
      const clientIdle: Record<string, number> = {}
      const files: Record<string, number> = {}
      const memBreakdown: Record<string, number> = {}
      const schemaRegionMem: Record<string, number> = {}
      const scanSum: Record<string, number> = {}
      const scanCnt: Record<string, number> = {}
      let gcSum = 0, gcCnt = 0
      let jvmThreadsLive = m['jvm_threads_live_threads'] || 0
      // system engine holders
      let sysCpuCores = 0
      let sysCpuLoad = 0
      let sysFree = 0, sysTotal = 0
      let swapTotal = 0, swapFree = 0
      let procMax = 0, procTotal = 0, procFree = 0
      let diskTotal = 0, diskFree = 0, diskAvail = 0
      const threadActive: Record<string, number> = {}
      const threadCore: Record<string, number> = {}
      const threadLargest: Record<string, number> = {}
      const threadWaiting: Record<string, number> = {}
      const logback: Record<string, number> = {}
      const diskIoBusy: Record<string, number> = {}
      const diskIoSize: Record<string, number> = {}
      const diskIoOps: Record<string, number> = {}
      let processIoSize = 0, processIoOps = 0
      const rxBytes: Record<string, number> = {}
      const txBytes: Record<string, number> = {}
      const rxPkts: Record<string, number> = {}
      const txPkts: Record<string, number> = {}
      let connections = 0

      for (const it of items) {
        if (it.name === 'quantity_total') {
          quantitySum += it.value
          const db = it.labels.database
          const reg = it.labels.region
          if (db) quantityByDB[db] = (quantityByDB[db] || 0) + it.value
          if (db && reg) quantityByRegion[`${db}/${reg}`] = (quantityByRegion[`${db}/${reg}`] || 0) + it.value
        } else if (it.name === 'thrift_connections') {
          const key = it.labels.name || 'unknown'
          thriftConn[key] = (thriftConn[key] || 0) + it.value
        } else if (it.name === 'thrift_active_threads') {
          const key = it.labels.name || 'unknown'
          thriftActiveThreads[key] = (thriftActiveThreads[key] || 0) + it.value
        } else if (it.name === 'client_manager') {
          const nm = it.labels.name
          const type = it.labels.type || 'default'
          if (nm === 'client_manager_num_active') clientActive[type] = (clientActive[type] || 0) + it.value
          if (nm === 'client_manager_num_idle') clientIdle[type] = (clientIdle[type] || 0) + it.value
        } else if (it.name === 'file_count' || it.name === 'file_global_count') {
          const key = it.labels.name || 'total'
          files[key] = (files[key] || 0) + it.value
        } else if (it.name === 'file_size' || it.name === 'file_global_size') {
          // reserved for future UI
        } else if (it.name === 'mem') {
          const key = it.labels.name || 'other'
          memBreakdown[key] = (memBreakdown[key] || 0) + it.value
        } else if (it.name === 'schema_region') {
          const key = it.labels.name || 'other'
          schemaRegionMem[key] = (schemaRegionMem[key] || 0) + it.value
        } else if (it.name === 'jvm_gc_pause_seconds_sum') {
          gcSum += it.value
        } else if (it.name === 'jvm_gc_pause_seconds_count') {
          gcCnt += it.value
        } else if (it.name === 'series_scan_cost_seconds_sum') {
          const stage = it.labels.stage || 'unknown'
          scanSum[stage] = (scanSum[stage] || 0) + it.value
        } else if (it.name === 'series_scan_cost_seconds_count') {
          const stage = it.labels.stage || 'unknown'
          scanCnt[stage] = (scanCnt[stage] || 0) + it.value
        } else if (it.name === 'sys_cpu_cores') {
          sysCpuCores = Math.max(sysCpuCores, it.value)
        } else if (it.name === 'sys_cpu_load') {
          sysCpuLoad = it.value
        } else if (it.name === 'sys_free_physical_memory_size') {
          sysFree = it.value
        } else if (it.name === 'sys_total_physical_memory_size') {
          sysTotal = it.value
        } else if (it.name === 'sys_total_swap_space_size') {
          swapTotal = it.value
        } else if (it.name === 'sys_free_swap_space_size') {
          swapFree = it.value
        } else if (it.name === 'process_max_mem') {
          procMax = it.value
        } else if (it.name === 'process_total_mem') {
          procTotal = it.value
        } else if (it.name === 'process_free_mem') {
          procFree = it.value
        } else if (it.name === 'sys_disk_total_space') {
          diskTotal = it.value
        } else if (it.name === 'sys_disk_free_space') {
          diskFree = it.value
        } else if (it.name === 'sys_disk_available_space') {
          diskAvail = it.value
        } else if (it.name === 'thread_pool_active_thread_count') {
          const pool = it.labels.name || 'pool'
          threadActive[pool] = it.value
        } else if (it.name === 'thread_pool_core_size') {
          const pool = it.labels.name || 'pool'
          threadCore[pool] = it.value
        } else if (it.name === 'thread_pool_largest_pool_size') {
          const pool = it.labels.name || 'pool'
          threadLargest[pool] = it.value
        } else if (it.name === 'thread_pool_waiting_task_count') {
          const pool = it.labels.name || 'pool'
          threadWaiting[pool] = it.value
        } else if (it.name === 'logback_events_total') {
          const level = it.labels.level || 'all'
          logback[level] = (logback[level] || 0) + it.value
        } else if (it.name === 'disk_io_busy_percentage') {
          const dev = it.labels.name || 'disk'
          diskIoBusy[dev] = it.value
        } else if (it.name === 'disk_io_size') {
          const dev = it.labels.name || 'disk'
          diskIoSize[dev] = (diskIoSize[dev] || 0) + it.value
        } else if (it.name === 'disk_io_ops') {
          const dev = it.labels.name || 'disk'
          diskIoOps[dev] = (diskIoOps[dev] || 0) + it.value
        } else if (it.name === 'process_io_size') {
          processIoSize += it.value
        } else if (it.name === 'process_io_ops') {
          processIoOps += it.value
        } else if (it.name === 'received_bytes') {
          const nic = it.labels.name || 'nic'
          rxBytes[nic] = (rxBytes[nic] || 0) + it.value
        } else if (it.name === 'transmitted_bytes') {
          const nic = it.labels.name || 'nic'
          txBytes[nic] = (txBytes[nic] || 0) + it.value
        } else if (it.name === 'received_packets') {
          const nic = it.labels.name || 'nic'
          rxPkts[nic] = (rxPkts[nic] || 0) + it.value
        } else if (it.name === 'transmitted_packets') {
          const nic = it.labels.name || 'nic'
          txPkts[nic] = (txPkts[nic] || 0) + it.value
        } else if (it.name === 'connection_num') {
          connections += it.value
        }
      }

      // compute write points per second by delta
      let writePps = 0
      const prev = prevRef.current
      const writePpsByDB: Record<string, number> = {}
      const writePpsByRegion: Record<string, number> = {}
      let gcPauseAvg = 0
      const scanStageAvg: Record<string, number> = {}
      const logEventsPerMin: Record<string, number> = {}
      const diskIoOpsRate: Record<string, number> = {}
      const diskIoSizeRate: Record<string, number> = {}
      let procBytesRate = 0, procOpsRate = 0
      let rxBps = 0, txBps = 0, rxPps = 0, txPps = 0
      let diskBusyAvg = 0
      if (prev) {
        const dt = (now - prev.ts) / 1000
        if (dt > 0) {
          if (quantitySum >= prev.quantityTotal) writePps = (quantitySum - prev.quantityTotal) / dt
          for (const k of Object.keys(quantityByDB)) {
            const pv = prev.quantityByDB[k] || 0
            const cv = quantityByDB[k]
            if (cv >= pv) writePpsByDB[k] = (cv - pv) / dt
          }
          for (const k of Object.keys(quantityByRegion)) {
            const pv = prev.quantityByRegion[k] || 0
            const cv = quantityByRegion[k]
            if (cv >= pv) writePpsByRegion[k] = (cv - pv) / dt
          }
          if (gcCnt >= prev.gcCnt && gcSum >= prev.gcSum) {
            const dCnt = gcCnt - prev.gcCnt
            const dSum = gcSum - prev.gcSum
            if (dCnt > 0) gcPauseAvg = dSum / dCnt
          }
          const stages = ['read_chunk','init_chunk_reader','construct_chunk_reader']
          for (const s of stages) {
            const dSum = (scanSum[s] || 0) - (prev.scanSum[s] || 0)
            const dCnt = (scanCnt[s] || 0) - (prev.scanCnt[s] || 0)
            if (dCnt > 0 && dSum >= 0) scanStageAvg[s] = dSum / dCnt
          }
          for (const lvl of Object.keys(logback)) {
            const d = (logback[lvl] || 0) - (prev.logback?.[lvl] || 0)
            if (d >= 0) logEventsPerMin[lvl] = d / dt * 60
          }
          for (const dev of Object.keys(diskIoOps)) {
            const d = (diskIoOps[dev] || 0) - (prev.diskIoOps?.[dev] || 0)
            if (d >= 0) diskIoOpsRate[dev] = d / dt
          }
          for (const dev of Object.keys(diskIoSize)) {
            const d = (diskIoSize[dev] || 0) - (prev.diskIoSize?.[dev] || 0)
            if (d >= 0) diskIoSizeRate[dev] = d / dt
          }
          if (processIoSize >= prev.processIoSize) procBytesRate = (processIoSize - prev.processIoSize) / dt
          if (processIoOps >= prev.processIoOps) procOpsRate = (processIoOps - prev.processIoOps) / dt
          const sum = (o: Record<string, number>) => Object.values(o).reduce((a,b)=>a+(b||0),0)
          const dRx = sum(rxBytes) - sum(prev.rxBytes||{})
          const dTx = sum(txBytes) - sum(prev.txBytes||{})
          const dRxP = sum(rxPkts) - sum(prev.rxPkts||{})
          const dTxP = sum(txPkts) - sum(prev.txPkts||{})
          if (dRx >= 0) rxBps = dRx / dt
          if (dTx >= 0) txBps = dTx / dt
          if (dRxP >= 0) rxPps = dRxP / dt
          if (dTxP >= 0) txPps = dTxP / dt
          const busyVals = Object.values(diskIoBusy).filter(v => Number.isFinite(v))
          if (busyVals.length) diskBusyAvg = busyVals.reduce((a,b)=>a+b,0)/busyVals.length
        }
      }
      prevRef.current = {
        ts: now,
        quantityTotal: quantitySum,
        quantityByDB, quantityByRegion,
        gcSum, gcCnt,
        scanSum, scanCnt,
        logback,
        diskIoSize, diskIoOps,
        processIoSize, processIoOps,
        rxBytes, txBytes, rxPkts, txPkts,
      }
      setDnStats({
        writePps,
        thriftConn, thriftActiveThreads, clientActive, clientIdle, files,
        writePpsByDB, writePpsByRegion,
        memBreakdown, schemaRegionMem,
        scanStageAvg, gcPauseAvg,
        jvmThreadsLive,
        sysCpuCores, sysCpuLoad: sysCpuLoad*100,
        sysMemPercent: sysTotal ? (1 - sysFree/sysTotal) * 100 : 0,
        swapUsed: swapTotal - swapFree, swapTotal,
        procMem: { max: procMax, total: procTotal, free: procFree },
        diskSpace: { used: diskTotal - diskFree, total: diskTotal, available: diskAvail },
        threadPool: { active: threadActive, core: threadCore, largest: threadLargest, waiting: threadWaiting, doneRate: {} },
        logEventsPerMin,
        diskIoBusy,
        diskIoOpsRate,
        diskIoSizeRate,
        procIo: { bytesRate: procBytesRate, opsRate: procOpsRate },
        net: { rxBps, txBps, rxPps, txPps },
        connections,
      })
      setSeriesWritePps(prev => [...prev, [now, writePps]].slice(-60))
      const sysMemPercent = sysTotal ? (1 - sysFree / sysTotal) * 100 : 0
      setSeriesSysMem(prev => [...prev, [now, sysMemPercent]].slice(-60))
      setSeriesSysLoad(prev => [...prev, [now, sysCpuLoad * 100]].slice(-60))
      setSeriesDiskBusyAvg(prev => [...prev, [now, diskBusyAvg]].slice(-60))
      setSeriesNetRx(prev => [...prev, [now, rxBps]].slice(-60))
      setSeriesNetTx(prev => [...prev, [now, txBps]].slice(-60))
      setSeriesProcBytes(prev => [...prev, [now, procBytesRate]].slice(-60))
      setSeriesProcOps(prev => [...prev, [now, procOpsRate]].slice(-60))
      setSeriesConnections(prev => [...prev, [now, connections]].slice(-60))
      setMetricsOk(true)
      setLastError(null)
      onSummaryUpdate?.({
        sysCpu,
        procCpu,
        memPercent: memMax ? (memUsed / memMax) * 100 : 0,
        writePps,
        netRxBps: rxBps,
        netTxBps: txBps,
        connections,
        metricsOk: true,
        timestamp: now,
      })
    } catch (e: any) {
      resetSummary(false, e?.message || t('监控数据获取失败', 'Metrics fetch failed'))
    }
  }, [promEndpoint, onSummaryUpdate])

  React.useEffect(() => { fetchMetrics() }, [fetchMetrics])
  React.useEffect(() => {
    if (!auto) return
    const timer = window.setInterval(fetchMetrics, 5000)
    return () => window.clearInterval(timer)
  }, [auto, fetchMetrics])
  React.useEffect(() => {
    onSummaryUpdate?.(null)
    return () => { onSummaryUpdate?.(null) }
  }, [nodeId, onSummaryUpdate])

  const systemCpuLabel = t('系统 CPU', 'System CPU')
  const processCpuLabel = t('进程 CPU', 'Process CPU')
  const memoryUsageLabel = t('内存使用率', 'Memory usage')
  const writePpsLabel = t('写点数/秒', 'Write points/s')
  const cpuTrendLabel = t('CPU 趋势', 'CPU trend')
  const memTrendLabel = t('内存趋势', 'Memory trend')
  const sysMemTrendLabel = t('系统内存趋势', 'System memory trend')
  const writeTrendLabel = t('写点数/秒 趋势', 'Write points/s trend')
  const sysCpuTrendName = t('系统CPU', 'System CPU')
  const memoryUsageName = t('内存使用率', 'Memory usage')
  const writePpsName = t('写点数/秒', 'Write points/s')
  const sysMemUsageName = t('系统内存使用率', 'System memory usage')
  const sysCpuLoadName = t('系统 CPU 负载', 'System CPU load')
  const diskBusyAvgName = t('磁盘忙碌率(平均)', 'Disk busy rate (avg)')
  const rxBytesLabel = t('接收字节/s', 'Rx B/s')
  const txBytesLabel = t('发送字节/s', 'Tx B/s')
  const bytesPerSecLabel = t('字节/s', 'Bytes/s')
  const opsPerSecLabel = t('操作/s', 'Ops/s')
  const rxPacketsLabel = t('接收包/s', 'Rx packets/s')
  const txPacketsLabel = t('发送包/s', 'Tx packets/s')
  const connectionsName = t('连接数', 'Connections')

  const cpuOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: sysCpuTrendName, data: seriesCPU, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }

  const memOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: memoryUsageName, data: seriesMem, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }

  const writePpsOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: '{value}/s' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: writePpsName, data: seriesWritePps, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const sysMemOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: sysMemUsageName, data: seriesSysMem, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const sysLoadOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: sysCpuLoadName, data: seriesSysLoad, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const diskBusyOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: diskBusyAvgName, data: seriesDiskBusyAvg, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const netThroughputOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: (v: number) => formatNum(v) + '/s' } },
    tooltip: { trigger: 'axis' },
    legend: { data: [rxBytesLabel, txBytesLabel] },
    series: [
      { type: 'line', name: rxBytesLabel, data: seriesNetRx, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
      { type: 'line', name: txBytesLabel, data: seriesNetTx, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
    ],
  }
  const procIoOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: (v: number) => formatNum(v) + '/s' } },
    tooltip: { trigger: 'axis' },
    legend: { data: [bytesPerSecLabel, opsPerSecLabel] },
    series: [
      { type: 'line', name: bytesPerSecLabel, data: seriesProcBytes, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
      { type: 'line', name: opsPerSecLabel, data: seriesProcOps, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
    ],
  }
  const connectionsOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0 },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: connectionsName, data: seriesConnections, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }

  const memPercent = snapshot.memMax ? (snapshot.memUsed / snapshot.memMax) * 100 : 0
  const memColor = memPercent > 80 ? '#ff4d4f' : memPercent > 60 ? '#faad14' : '#52c41a'
  const sysCpuColor = snapshot.sysCpu > 80 ? '#ff4d4f' : snapshot.sysCpu > 60 ? '#faad14' : '#52c41a'
  const procCpuColor = snapshot.procCpu > 80 ? '#ff4d4f' : snapshot.procCpu > 60 ? '#faad14' : '#52c41a'

  return (
    <div className="resource-monitor-pane">
      <Space className="resource-monitor-toolbar" size="middle" wrap>
        <Typography.Text type="secondary">{t('自动刷新', 'Auto refresh')}</Typography.Text>
        <Switch checked={auto} onChange={setAuto} />
        <Divider type="vertical" />
        <Typography.Text type="secondary">{t('监控状态', 'Monitoring status')}</Typography.Text>
        <span title={lastError || ''}>
          {metricsOk === null ? (
            <Badge status="default" text={t('未知', 'Unknown')} />
          ) : metricsOk ? (
            <Badge status="success" text={t('可用', 'Available')} />
          ) : (
            <Badge status="error" text={t('不可用', 'Unavailable')} />
          )}
        </span>
        <Divider type="vertical" />
        <Button size="small" onClick={() => setCfgOpen(true)}>{t('配置展示卡片', 'Configure cards')}</Button>
      </Space>
      <Row gutter={[12,12]}>
        {selectedKeys.includes('sysCpuStat') && (
          <Col span={8}><Card><Statistic title={systemCpuLabel} value={snapshot.sysCpu} precision={1} suffix="%" valueStyle={{ color: sysCpuColor }} /></Card></Col>
        )}
        {selectedKeys.includes('procCpuStat') && (
          <Col span={8}><Card><Statistic title={processCpuLabel} value={snapshot.procCpu} precision={1} suffix="%" valueStyle={{ color: procCpuColor }} /></Card></Col>
        )}
        {selectedKeys.includes('memUsageStat') && (
          <Col span={8}><Card><Statistic title={memoryUsageLabel} value={memPercent} precision={1} suffix="%" valueStyle={{ color: memColor }} /></Card></Col>
        )}
        {selectedKeys.includes('cpuTrend') && (
          <Col span={12}><Card title={cpuTrendLabel}><ReactECharts option={cpuOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('memTrend') && (
          <Col span={12}><Card title={memTrendLabel}><ReactECharts option={memOption} style={{ height: 220 }} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['writePpsStat','writePpsTrend','writePpsByDB','writePpsByRegion'].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('吞吐与写入', 'Throughput & write')}</Divider></Col>
        )}
        {selectedKeys.includes('writePpsStat') && (
          <Col span={8}><Card><Statistic title={writePpsLabel} value={dnStats.writePps} precision={0} suffix="/s" /></Card></Col>
        )}
        {selectedKeys.includes('writePpsTrend') && (
          <Col span={12}><Card title={writeTrendLabel}><ReactECharts option={writePpsOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('writePpsByDB') && (
          <Col span={12}><Card title={t('按库 写点数/秒', 'Write points/s by database')}><SmallKVs data={topN(dnStats.writePpsByDB, 10)} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('writePpsByRegion') && (
          <Col span={12}><Card title={t('按库-Region 写点数/秒', 'Write points/s by DB-region')}><SmallKVs data={topN(dnStats.writePpsByRegion, 10)} emptyText={t('无', 'None')} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['memBreakdown','schemaRegionMem'].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('内存与缓存', 'Memory & cache')}</Divider></Col>
        )}
        {selectedKeys.includes('memBreakdown') && (
          <Col span={12}><Card title={t('内存明细', 'Memory breakdown')}><SmallKVs data={topNBytes(dnStats.memBreakdown, 12)} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('schemaRegionMem') && (
          <Col span={12}><Card title="SchemaRegion" ><SmallKVs data={topNBytes(dnStats.schemaRegionMem, 12)} emptyText={t('无', 'None')} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['scanAvgReadChunk','scanAvgInitReader','scanAvgConstructReader'].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('查询扫描阶段（高级）', 'Query scan phase (advanced)')}</Divider></Col>
        )}
        {selectedKeys.includes('scanAvgReadChunk') && (
          <Col span={8}><Card><Statistic title={t('read_chunk 平均耗时', 'read_chunk avg duration')} value={dnStats.scanStageAvg['read_chunk'] || 0} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('scanAvgInitReader') && (
          <Col span={8}><Card><Statistic title={t('init_chunk_reader 平均耗时', 'init_chunk_reader avg duration')} value={dnStats.scanStageAvg['init_chunk_reader'] || 0} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('scanAvgConstructReader') && (
          <Col span={8}><Card><Statistic title={t('construct_chunk_reader 平均耗时', 'construct_chunk_reader avg duration')} value={dnStats.scanStageAvg['construct_chunk_reader'] || 0} precision={3} suffix="s" /></Card></Col>
        )}

        {(selectedKeys.some(k => ['gcPauseAvg','jvmThreadsLive'].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('JVM 与系统', 'JVM & system')}</Divider></Col>
        )}
        {selectedKeys.includes('gcPauseAvg') && (
          <Col span={8}><Card><Statistic title={t('GC 平均暂停', 'GC avg pause')} value={dnStats.gcPauseAvg} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('jvmThreadsLive') && (
          <Col span={8}><Card><Statistic title={t('JVM 线程数', 'JVM live threads')} value={dnStats.jvmThreadsLive} precision={0} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['thriftConn','clientPool','fileCounts'].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('扩展', 'Extras')}</Divider></Col>
        )}
        {selectedKeys.includes('thriftConn') && (
          <Col span={8}><Card title={t('Thrift 连接', 'Thrift connections')}><SmallKVs data={dnStats.thriftConn} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('clientPool') && (
          <Col span={8}><Card title={t('活跃/空闲客户端', 'Active/idle clients')}><SmallKVs data={mergePairs(dnStats.clientActive, dnStats.clientIdle, t('活跃', 'Active'), t('空闲', 'Idle'))} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('fileCounts') && (
          <Col span={8}><Card title={t('文件数量', 'File counts')}><SmallKVs data={dnStats.files} emptyText={t('无', 'None')} /></Card></Col>
        )}

        {(selectedKeys.some(k => [
          'sysCpuCores','sysMemTrend','swapStat','procMemStat','diskSpaceStat','threadPoolOverview','logEventsRate','diskIoBusyTop','diskIoOpsRateTop','diskIoSizeRateTop','diskBusyTrend','procIoRates','netThroughput','netPackets','connections'
        ].includes(k))) && (
          <Col span={24}><Divider orientation="left">{t('系统引擎', 'System engine')}</Divider></Col>
        )}
        {selectedKeys.includes('sysCpuCores') && (
          <Col span={8}><Card><Statistic title={t('CPU 核心数', 'CPU cores')} value={dnStats.sysCpuCores} precision={0} /></Card></Col>
        )}
        {selectedKeys.includes('sysMemTrend') && (
          <Col span={12}><Card title={t('系统内存趋势', 'System memory trend')}><ReactECharts option={sysMemOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('swapStat') && (
          <Col span={8}><Card><SmallKVs data={{ [t('使用', 'Used')]: dnStats.swapUsed, [t('总计', 'Total')]: dnStats.swapTotal }} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('procMemStat') && (
          <Col span={8}><Card title={t('进程内存', 'Process memory')}>
            <SmallKVs data={{ [t('最大', 'Max')]: dnStats.procMem.max, [t('总计', 'Total')]: dnStats.procMem.total, [t('可用', 'Available')]: dnStats.procMem.free }} emptyText={t('无', 'None')} />
          </Card></Col>
        )}
        {selectedKeys.includes('diskSpaceStat') && (
          <Col span={8}><Card title={t('磁盘空间', 'Disk space')}>
            <SmallKVs data={{ [t('已用', 'Used')]: dnStats.diskSpace.used, [t('总计', 'Total')]: dnStats.diskSpace.total, [t('可用', 'Available')]: dnStats.diskSpace.available }} emptyText={t('无', 'None')} />
          </Card></Col>
        )}
        {selectedKeys.includes('threadPoolOverview') && (
          <Col span={12}><Card title={t('线程池状态', 'Thread pool overview')}>
            <SmallKVs data={prefixKeys(t('活跃', 'Active'), dnStats.threadPool.active)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys(t('核心', 'Core'), dnStats.threadPool.core)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys(t('最大', 'Max'), dnStats.threadPool.largest)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys(t('等待', 'Waiting'), dnStats.threadPool.waiting)} />
          </Card></Col>
        )}
        {selectedKeys.includes('logEventsRate') && (
          <Col span={12}><Card title={t('日志事件/分钟', 'Log events per minute')}><SmallKVs data={dnStats.logEventsPerMin} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('diskIoBusyTop') && (
          <Col span={8}><Card title={t('磁盘忙碌率 Top', 'Disk busy rate top')}><SmallKVs data={topN(dnStats.diskIoBusy, 8)} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('diskIoOpsRateTop') && (
          <Col span={8}><Card title={t('磁盘 IOPS Top', 'Disk IOPS top')}><SmallKVs data={topN(dnStats.diskIoOpsRate, 8)} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('diskIoSizeRateTop') && (
          <Col span={8}><Card title={t('磁盘吞吐 Top(Bytes/s)', 'Disk throughput top (Bytes/s)')}><SmallKVs data={topN(dnStats.diskIoSizeRate, 8)} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('diskBusyTrend') && (
          <Col span={12}><Card title={t('磁盘忙碌率趋势(平均)', 'Disk busy trend (avg)')}><ReactECharts option={diskBusyOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('procIoRates') && (
          <Col span={8}><Card title={t('进程 IO 速率', 'Process IO rate')}><SmallKVs data={{ [bytesPerSecLabel]: dnStats.procIo.bytesRate, [opsPerSecLabel]: dnStats.procIo.opsRate }} emptyText={t('无', 'None')} /></Card></Col>
        )}
        {selectedKeys.includes('netThroughput') && (
          <Col span={8}><Card title={t('网络吞吐', 'Network throughput')}>
            <SmallKVs data={{ [rxBytesLabel]: dnStats.net.rxBps, [txBytesLabel]: dnStats.net.txBps }} emptyText={t('无', 'None')} />
          </Card></Col>
        )}
        {selectedKeys.includes('netThroughputTrend') && (
          <Col span={12}><Card title={t('网络吞吐趋势', 'Network throughput trend')}><ReactECharts option={netThroughputOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('netPackets') && (
          <Col span={8}><Card title={t('网络包速率', 'Network packets rate')}>
            <SmallKVs data={{ [rxPacketsLabel]: dnStats.net.rxPps, [txPacketsLabel]: dnStats.net.txPps }} emptyText={t('无', 'None')} />
          </Card></Col>
        )}
        {selectedKeys.includes('connections') && (
          <Col span={8}><Card><Statistic title={t('连接数', 'Connections')} value={dnStats.connections} precision={0} /></Card></Col>
        )}
        {selectedKeys.includes('connectionsTrend') && (
          <Col span={12}><Card title={t('连接数趋势', 'Connections trend')}><ReactECharts option={connectionsOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('procIoTrend') && (
          <Col span={12}><Card title={t('进程 IO 趋势', 'Process IO trend')}><ReactECharts option={procIoOption} style={{ height: 220 }} /></Card></Col>
        )}

        <Col span={24}>
          <Card title={t('导出最近 5 分钟趋势', 'Export last 5 minutes trend')}>
            <Space>
              {selectedKeys.includes('cpuTrend') && <a onClick={() => exportCsv('cpu_recent.csv', ['ts','system_cpu'], seriesCPU)}>{t('导出 CPU', 'Export CPU')}</a>}
              {selectedKeys.includes('memTrend') && <a onClick={() => exportCsv('memory_recent.csv', ['ts','mem_usage_percent'], seriesMem)}>{t('导出 内存', 'Export memory')}</a>}
              {selectedKeys.includes('writePpsTrend') && <a onClick={() => exportCsv('write_pps_recent.csv', ['ts','write_points_per_second'], seriesWritePps)}>{t('导出 写点数/秒', 'Export write points/s')}</a>}
            </Space>
          </Card>
        </Col>
      </Row>

      <Modal open={cfgOpen} onCancel={() => setCfgOpen(false)} title={t('选择展示的监控卡片', 'Choose metric cards to display')} okText={t('保存', 'Save')} onOk={async () => {
        try {
          await fetch('/api/resource-cards', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nodeId, keys: selectedKeys }),
          })
          setCfgOpen(false)
        } catch { setCfgOpen(false) }
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {catalog.map(group => (
            <div key={group.group}>
              <div style={{ fontWeight: 500, marginBottom: 6 }}>{group.group}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {group.items.map(i => (
                  <Checkbox
                    key={i.key}
                    checked={selectedKeys.includes(i.key)}
                    onChange={(e) => {
                      setSelectedKeys(prev => {
                        const has = prev.includes(i.key)
                        if (e.target.checked && !has) return [...prev, i.key]
                        if (!e.target.checked && has) return prev.filter(k => k !== i.key)
                        return prev
                      })
                    }}
                  >{i.label}</Checkbox>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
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

function SmallKVs({ data, emptyText }: { data: Record<string, number>, emptyText?: string }) {
  const { t } = useI18n()
  const keys = Object.keys(data)
  if (keys.length === 0) return <Typography.Text type="secondary">{emptyText || t('暂无', 'None')}</Typography.Text>
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
      {keys.sort().map(k => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#8c8c8c' }}>{k}</span>
          <span style={{ fontWeight: 500 }}>{Number.isFinite(data[k]) ? formatNum(data[k]) : '-'}</span>
        </div>
      ))}
    </div>
  )
}

function mergePairs(
  a: Record<string, number>,
  b: Record<string, number>,
  activeLabel: string,
  idleLabel: string,
) {
  const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]))
  const out: Record<string, number> = {}
  for (const k of keys) {
    const av = a[k] || 0
    const bv = b[k] || 0
    out[`${k} ${activeLabel}`] = av
    out[`${k} ${idleLabel}`] = bv
  }
  return out
}

function topN(obj: Record<string, number>, n: number) {
  const entries = Object.entries(obj).sort((a,b) => (b[1]||0) - (a[1]||0)).slice(0, n)
  const m: Record<string, number> = {}
  for (const [k,v] of entries) m[k] = v
  return m
}

function topNBytes(obj: Record<string, number>, n: number) {
  const entries = Object.entries(obj).sort((a,b) => (b[1]||0) - (a[1]||0)).slice(0, n)
  const m: Record<string, number> = {}
  for (const [k,v] of entries) m[k] = v
  return m
}

function prefixKeys(prefix: string, obj: Record<string, number>) {
  const m: Record<string, number> = {}
  for (const k of Object.keys(obj)) m[`${prefix}:${k}`] = obj[k]
  return m
}

function formatNum(v: number) {
  if (!Number.isFinite(v)) return '-'
  if (Math.abs(v) >= 1e12) return (v/1e12).toFixed(2) + 'T'
  if (Math.abs(v) >= 1e9) return (v/1e9).toFixed(2) + 'G'
  if (Math.abs(v) >= 1e6) return (v/1e6).toFixed(2) + 'M'
  if (Math.abs(v) >= 1e3) return (v/1e3).toFixed(2) + 'K'
  return String(Math.round(v))
}
