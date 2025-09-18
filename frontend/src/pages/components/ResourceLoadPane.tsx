import React from 'react'
import { Card, Col, Row, Statistic, Space, Switch, Typography, Divider, Badge, Button, Modal, Checkbox } from 'antd'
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

// Parse Prometheus exposition into detailed triplets
function parsePromDetailed(text: string) {
  type Item = { name: string; labels: Record<string, string>; value: number }
  const items: Item[] = []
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
      items.push({ name, labels, value })
    }
  }
  return items
}

export default function ResourceLoadPane({ nodeId }: { nodeId: string }) {
  type CardKey =
    | 'sysCpuStat' | 'procCpuStat' | 'memUsageStat' | 'cpuTrend' | 'memTrend'
    | 'writePpsStat' | 'writePpsTrend' | 'writePpsByDB' | 'writePpsByRegion'
    | 'memBreakdown' | 'schemaRegionMem'
    | 'scanAvgReadChunk' | 'scanAvgInitReader' | 'scanAvgConstructReader'
    | 'gcPauseAvg' | 'jvmThreadsLive'
    | 'thriftConn' | 'clientPool' | 'fileCounts'
    // System Engine
    | 'sysCpuLoad' | 'sysCpuCores' | 'sysMemStat' | 'sysMemTrend'
    | 'swapStat' | 'procMemStat' | 'diskSpaceStat'
    | 'threadPoolOverview' | 'logEventsRate'
    | 'diskIoBusyTop' | 'diskIoOpsRateTop' | 'diskIoSizeRateTop' | 'diskBusyTrend'
    | 'procIoRates' | 'netThroughput' | 'netPackets' | 'connections'
    | 'netThroughputTrend' | 'procIoTrend' | 'connectionsTrend';

  const catalog: { group: string; items: { key: CardKey; label: string }[] }[] = [
    { group: '基础/系统', items: [
      { key: 'sysCpuStat', label: '系统 CPU' },
      { key: 'procCpuStat', label: '进程 CPU' },
      { key: 'memUsageStat', label: '内存使用率' },
      { key: 'cpuTrend', label: 'CPU 趋势' },
      { key: 'memTrend', label: '内存趋势' },
    ]},
    { group: '吞吐与写入', items: [
      { key: 'writePpsStat', label: '写点数/秒 (总)' },
      { key: 'writePpsTrend', label: '写点数/秒 趋势' },
      { key: 'writePpsByDB', label: '写点数/秒（按库）' },
      { key: 'writePpsByRegion', label: '写点数/秒（按库-Region）' },
    ]},
    { group: '内存与缓存', items: [
      { key: 'memBreakdown', label: '内存明细 (mem{name})' },
      { key: 'schemaRegionMem', label: 'SchemaRegion 内存' },
    ]},
    { group: '查询扫描阶段（高级）', items: [
      { key: 'scanAvgReadChunk', label: 'stage=read_chunk 平均耗时' },
      { key: 'scanAvgInitReader', label: 'stage=init_chunk_reader 平均耗时' },
      { key: 'scanAvgConstructReader', label: 'stage=construct_chunk_reader 平均耗时' },
    ]},
    { group: 'JVM 与系统', items: [
      { key: 'gcPauseAvg', label: 'GC 平均暂停(秒)' },
      { key: 'jvmThreadsLive', label: 'JVM 线程数' },
    ]},
    { group: '扩展', items: [
      { key: 'thriftConn', label: 'Thrift 连接数' },
      { key: 'clientPool', label: '客户端池 活跃/空闲' },
      { key: 'fileCounts', label: '文件数量' },
    ]},
    { group: '系统引擎', items: [
      { key: 'sysCpuLoad', label: '系统 CPU 负载' },
      { key: 'sysCpuCores', label: 'CPU 核心数' },
      { key: 'sysMemStat', label: '系统内存使用率' },
      { key: 'sysMemTrend', label: '系统内存趋势' },
      { key: 'swapStat', label: 'Swap 使用' },
      { key: 'procMemStat', label: '进程内存' },
      { key: 'diskSpaceStat', label: '磁盘空间' },
      { key: 'threadPoolOverview', label: '线程池状态' },
      { key: 'logEventsRate', label: '日志事件/分钟' },
      { key: 'diskIoBusyTop', label: '磁盘忙碌率 Top' },
      { key: 'diskIoOpsRateTop', label: '磁盘 IOPS Top' },
      { key: 'diskIoSizeRateTop', label: '磁盘吞吐 Top' },
      { key: 'diskBusyTrend', label: '磁盘忙碌率趋势(平均)' },
      { key: 'procIoRates', label: '进程 IO 速率' },
      { key: 'netThroughput', label: '网络吞吐' },
      { key: 'netThroughputTrend', label: '网络吞吐趋势' },
      { key: 'netPackets', label: '网络包速率' },
      { key: 'connections', label: '连接数' },
      { key: 'connectionsTrend', label: '连接数趋势' },
      { key: 'procIoTrend', label: '进程 IO 趋势' },
    ]},
  ]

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
  const [dnStats, setDnStats] = React.useState({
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
    // system engine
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
  })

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
    try {
      const baseQ = 'jvm_memory_used_bytes,jvm_memory_max_bytes,system_cpu_usage,process_cpu_usage,jvm_gc_pause_seconds_count,jvm_gc_pause_seconds_sum,jvm_threads_live_threads'
      const dnQ = [
        'quantity_total','thrift_connections','thrift_active_threads','client_manager','file_count','file_global_count','file_size','file_global_size','mem','schema_region',
        'series_scan_cost_seconds_sum','series_scan_cost_seconds_count','entry_seconds_count','entry_seconds_sum','performance_overview_seconds_sum','performance_overview_seconds_count',
        // system engine metrics
        'sys_cpu_cores','sys_cpu_load','process_cpu_load','process_cpu_time','user_time_percentage','module_user_time_percentage',
        'thread_pool_active_thread_count','thread_pool_core_size','thread_pool_largest_pool_size','thread_pool_waiting_task_count','thread_pool_done_task_count',
        'sys_free_physical_memory_size','sys_total_physical_memory_size','sys_committed_vm_size','linux_memory_size',
        'sys_total_swap_space_size','sys_free_swap_space_size',
        'process_max_mem','process_total_mem','process_free_mem',
        'sys_disk_total_space','sys_disk_free_space','sys_disk_available_space',
        'logback_events_total',
        'disk_io_busy_percentage','disk_io_size','disk_io_ops','disk_io_avg_time','disk_io_avg_size','disk_io_avg_queue_size',
        'process_io_size','process_io_ops',
        'received_bytes','transmitted_bytes','received_packets','transmitted_packets',
        'connection_num'
      ].join(',')
      const txt = await getText(`/api/metrics?q=${encodeURIComponent(baseQ + ',' + dnQ)}&nodeId=${encodeURIComponent(nodeId)}`)
      const m = parseMetrics(txt)
      const items = parsePromDetailed(txt)
      const memUsed = m['jvm_memory_used_bytes'] || 0
      const memMax = m['jvm_memory_max_bytes'] || 0
      const sysCpu = (m['system_cpu_usage'] || 0) * 100
      const procCpu = (m['process_cpu_usage'] || 0) * 100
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
      setSeriesSysMem(prev => [...prev, [now, sysTotal ? (1 - sysFree/sysTotal) * 100 : 0]].slice(-60))
      setSeriesSysLoad(prev => [...prev, [now, sysCpuLoad*100]].slice(-60))
      setSeriesDiskBusyAvg(prev => [...prev, [now, diskBusyAvg]].slice(-60))
      setSeriesNetRx(prev => [...prev, [now, rxBps]].slice(-60))
      setSeriesNetTx(prev => [...prev, [now, txBps]].slice(-60))
      setSeriesProcBytes(prev => [...prev, [now, procBytesRate]].slice(-60))
      setSeriesProcOps(prev => [...prev, [now, procOpsRate]].slice(-60))
      setSeriesConnections(prev => [...prev, [now, connections]].slice(-60))
      setMetricsOk(true)
      setLastError(null)
    } catch (e: any) {
      setMetricsOk(false)
      try { setLastError(e?.message || 'metrics fetch failed') } catch { setLastError('metrics fetch failed') }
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

  const writePpsOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: '{value}/s' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '写点数/秒', data: seriesWritePps, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const sysMemOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '系统内存使用率', data: seriesSysMem, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const sysLoadOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '系统 CPU 负载', data: seriesSysLoad, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const diskBusyOption = {
    grid: { left: 32, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '磁盘忙碌率(平均)', data: seriesDiskBusyAvg, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
  }
  const netThroughputOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: (v: number) => formatNum(v) + '/s' } },
    tooltip: { trigger: 'axis' },
    legend: { data: ['Rx B/s','Tx B/s'] },
    series: [
      { type: 'line', name: 'Rx B/s', data: seriesNetRx, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
      { type: 'line', name: 'Tx B/s', data: seriesNetTx, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
    ],
  }
  const procIoOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: (v: number) => formatNum(v) + '/s' } },
    tooltip: { trigger: 'axis' },
    legend: { data: ['Bytes/s','Ops/s'] },
    series: [
      { type: 'line', name: 'Bytes/s', data: seriesProcBytes, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
      { type: 'line', name: 'Ops/s', data: seriesProcOps, showSymbol: false, smooth: true, areaStyle: { opacity: 0.08 } },
    ],
  }
  const connectionsOption = {
    grid: { left: 36, right: 12, top: 12, bottom: 24 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', min: 0 },
    tooltip: { trigger: 'axis' },
    series: [{ type: 'line', name: '连接数', data: seriesConnections, showSymbol: false, smooth: true, areaStyle: { opacity: 0.1 } }],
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
        <Divider type="vertical" />
        <Typography.Text type="secondary">监控状态</Typography.Text>
        <span title={lastError || ''}>
          {metricsOk === null ? (
            <Badge status="default" text="未知" />
          ) : metricsOk ? (
            <Badge status="success" text="可用" />
          ) : (
            <Badge status="error" text="不可用" />
          )}
        </span>
        <Divider type="vertical" />
        <Button size="small" onClick={() => setCfgOpen(true)}>配置展示卡片</Button>
      </Space>
      <Row gutter={[12,12]}>
        {selectedKeys.includes('sysCpuStat') && (
          <Col span={8}><Card><Statistic title="系统 CPU" value={snapshot.sysCpu} precision={1} suffix="%" valueStyle={{ color: sysCpuColor }} /></Card></Col>
        )}
        {selectedKeys.includes('procCpuStat') && (
          <Col span={8}><Card><Statistic title="进程 CPU" value={snapshot.procCpu} precision={1} suffix="%" valueStyle={{ color: procCpuColor }} /></Card></Col>
        )}
        {selectedKeys.includes('memUsageStat') && (
          <Col span={8}><Card><Statistic title="内存使用率" value={memPercent} precision={1} suffix="%" valueStyle={{ color: memColor }} /></Card></Col>
        )}
        {selectedKeys.includes('cpuTrend') && (
          <Col span={12}><Card title="CPU 趋势"><ReactECharts option={cpuOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('memTrend') && (
          <Col span={12}><Card title="内存趋势"><ReactECharts option={memOption} style={{ height: 220 }} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['writePpsStat','writePpsTrend','writePpsByDB','writePpsByRegion'].includes(k))) && (
          <Col span={24}><Divider orientation="left">吞吐与写入</Divider></Col>
        )}
        {selectedKeys.includes('writePpsStat') && (
          <Col span={8}><Card><Statistic title="写点数/秒" value={dnStats.writePps} precision={0} suffix="/s" /></Card></Col>
        )}
        {selectedKeys.includes('writePpsTrend') && (
          <Col span={12}><Card title="写点数/秒 趋势"><ReactECharts option={writePpsOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('writePpsByDB') && (
          <Col span={12}><Card title="按库 写点数/秒"><SmallKVs data={topN(dnStats.writePpsByDB, 10)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('writePpsByRegion') && (
          <Col span={12}><Card title="按库-Region 写点数/秒"><SmallKVs data={topN(dnStats.writePpsByRegion, 10)} emptyText="无" /></Card></Col>
        )}

        {(selectedKeys.some(k => ['memBreakdown','schemaRegionMem'].includes(k))) && (
          <Col span={24}><Divider orientation="left">内存与缓存</Divider></Col>
        )}
        {selectedKeys.includes('memBreakdown') && (
          <Col span={12}><Card title="内存明细"><SmallKVs data={topNBytes(dnStats.memBreakdown, 12)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('schemaRegionMem') && (
          <Col span={12}><Card title="SchemaRegion 内存"><SmallKVs data={topNBytes(dnStats.schemaRegionMem, 12)} emptyText="无" /></Card></Col>
        )}

        {(selectedKeys.some(k => ['scanAvgReadChunk','scanAvgInitReader','scanAvgConstructReader'].includes(k))) && (
          <Col span={24}><Divider orientation="left">查询扫描阶段（高级）</Divider></Col>
        )}
        {selectedKeys.includes('scanAvgReadChunk') && (
          <Col span={8}><Card><Statistic title="read_chunk 平均耗时" value={dnStats.scanStageAvg['read_chunk'] || 0} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('scanAvgInitReader') && (
          <Col span={8}><Card><Statistic title="init_chunk_reader 平均耗时" value={dnStats.scanStageAvg['init_chunk_reader'] || 0} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('scanAvgConstructReader') && (
          <Col span={8}><Card><Statistic title="construct_chunk_reader 平均耗时" value={dnStats.scanStageAvg['construct_chunk_reader'] || 0} precision={3} suffix="s" /></Card></Col>
        )}

        {(selectedKeys.some(k => ['gcPauseAvg','jvmThreadsLive'].includes(k))) && (
          <Col span={24}><Divider orientation="left">JVM 与系统</Divider></Col>
        )}
        {selectedKeys.includes('gcPauseAvg') && (
          <Col span={8}><Card><Statistic title="GC 平均暂停" value={dnStats.gcPauseAvg} precision={3} suffix="s" /></Card></Col>
        )}
        {selectedKeys.includes('jvmThreadsLive') && (
          <Col span={8}><Card><Statistic title="JVM 线程数" value={dnStats.jvmThreadsLive} precision={0} /></Card></Col>
        )}

        {(selectedKeys.some(k => ['thriftConn','clientPool','fileCounts'].includes(k))) && (
          <Col span={24}><Divider orientation="left">扩展</Divider></Col>
        )}
        {selectedKeys.includes('thriftConn') && (
          <Col span={8}><Card title="Thrift 连接数"><SmallKVs data={dnStats.thriftConn} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('clientPool') && (
          <Col span={8}><Card title="活跃/空闲客户端"><SmallKVs data={mergePairs(dnStats.clientActive, dnStats.clientIdle)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('fileCounts') && (
          <Col span={8}><Card title="文件数量"><SmallKVs data={dnStats.files} emptyText="无" /></Card></Col>
        )}

        {(selectedKeys.some(k => [
          'sysCpuLoad','sysCpuCores','sysMemStat','sysMemTrend','swapStat','procMemStat','diskSpaceStat','threadPoolOverview','logEventsRate','diskIoBusyTop','diskIoOpsRateTop','diskIoSizeRateTop','diskBusyTrend','procIoRates','netThroughput','netPackets','connections'
        ].includes(k))) && (
          <Col span={24}><Divider orientation="left">系统引擎</Divider></Col>
        )}
        {selectedKeys.includes('sysCpuLoad') && (
          <Col span={8}><Card><Statistic title="系统 CPU 负载" value={dnStats.sysCpuLoad} precision={1} suffix="%" /></Card></Col>
        )}
        {selectedKeys.includes('sysCpuCores') && (
          <Col span={8}><Card><Statistic title="CPU 核心数" value={dnStats.sysCpuCores} precision={0} /></Card></Col>
        )}
        {selectedKeys.includes('sysMemStat') && (
          <Col span={8}><Card><Statistic title="系统内存使用率" value={dnStats.sysMemPercent} precision={1} suffix="%" /></Card></Col>
        )}
        {selectedKeys.includes('sysMemTrend') && (
          <Col span={12}><Card title="系统内存趋势"><ReactECharts option={sysMemOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('swapStat') && (
          <Col span={8}><Card><SmallKVs data={{ 使用: dnStats.swapUsed, 总计: dnStats.swapTotal }} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('procMemStat') && (
          <Col span={8}><Card title="进程内存">
            <SmallKVs data={{ 最大: dnStats.procMem.max, 总计: dnStats.procMem.total, 可用: dnStats.procMem.free }} emptyText="无" />
          </Card></Col>
        )}
        {selectedKeys.includes('diskSpaceStat') && (
          <Col span={8}><Card title="磁盘空间">
            <SmallKVs data={{ 已用: dnStats.diskSpace.used, 总计: dnStats.diskSpace.total, 可用: dnStats.diskSpace.available }} emptyText="无" />
          </Card></Col>
        )}
        {selectedKeys.includes('threadPoolOverview') && (
          <Col span={12}><Card title="线程池状态">
            <SmallKVs data={prefixKeys('活跃', dnStats.threadPool.active)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys('核心', dnStats.threadPool.core)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys('最大', dnStats.threadPool.largest)} />
            <Divider style={{ margin: '8px 0' }} />
            <SmallKVs data={prefixKeys('等待', dnStats.threadPool.waiting)} />
          </Card></Col>
        )}
        {selectedKeys.includes('logEventsRate') && (
          <Col span={12}><Card title="日志事件/分钟"><SmallKVs data={dnStats.logEventsPerMin} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('diskIoBusyTop') && (
          <Col span={8}><Card title="磁盘忙碌率 Top"><SmallKVs data={topN(dnStats.diskIoBusy, 8)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('diskIoOpsRateTop') && (
          <Col span={8}><Card title="磁盘 IOPS Top"><SmallKVs data={topN(dnStats.diskIoOpsRate, 8)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('diskIoSizeRateTop') && (
          <Col span={8}><Card title="磁盘吞吐 Top(Bytes/s)"><SmallKVs data={topN(dnStats.diskIoSizeRate, 8)} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('diskBusyTrend') && (
          <Col span={12}><Card title="磁盘忙碌率趋势(平均)"><ReactECharts option={diskBusyOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('procIoRates') && (
          <Col span={8}><Card title="进程 IO 速率"><SmallKVs data={{ 'Bytes/s': dnStats.procIo.bytesRate, 'Ops/s': dnStats.procIo.opsRate }} emptyText="无" /></Card></Col>
        )}
        {selectedKeys.includes('netThroughput') && (
          <Col span={8}><Card title="网络吞吐">
            <SmallKVs data={{ 'Rx B/s': dnStats.net.rxBps, 'Tx B/s': dnStats.net.txBps }} emptyText="无" />
          </Card></Col>
        )}
        {selectedKeys.includes('netThroughputTrend') && (
          <Col span={12}><Card title="网络吞吐趋势"><ReactECharts option={netThroughputOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('netPackets') && (
          <Col span={8}><Card title="网络包速率">
            <SmallKVs data={{ 'Rx P/s': dnStats.net.rxPps, 'Tx P/s': dnStats.net.txPps }} emptyText="无" />
          </Card></Col>
        )}
        {selectedKeys.includes('connections') && (
          <Col span={8}><Card><Statistic title="连接数" value={dnStats.connections} precision={0} /></Card></Col>
        )}
        {selectedKeys.includes('connectionsTrend') && (
          <Col span={12}><Card title="连接数趋势"><ReactECharts option={connectionsOption} style={{ height: 220 }} /></Card></Col>
        )}
        {selectedKeys.includes('procIoTrend') && (
          <Col span={12}><Card title="进程 IO 趋势"><ReactECharts option={procIoOption} style={{ height: 220 }} /></Card></Col>
        )}

        <Col span={24}>
          <Card title="导出最近 5 分钟趋势">
            <Space>
              {selectedKeys.includes('cpuTrend') && <a onClick={() => exportCsv('cpu_recent.csv', ['ts','system_cpu'], seriesCPU)}>导出 CPU</a>}
              {selectedKeys.includes('memTrend') && <a onClick={() => exportCsv('memory_recent.csv', ['ts','mem_usage_percent'], seriesMem)}>导出 内存</a>}
              {selectedKeys.includes('writePpsTrend') && <a onClick={() => exportCsv('write_pps_recent.csv', ['ts','write_points_per_second'], seriesWritePps)}>导出 写点数/秒</a>}
            </Space>
          </Card>
        </Col>
      </Row>

      <Modal open={cfgOpen} onCancel={() => setCfgOpen(false)} onOk={async () => {
        try {
          await fetch('/api/resource-cards', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nodeId, keys: selectedKeys }),
          })
          setCfgOpen(false)
        } catch { setCfgOpen(false) }
      }} title="选择展示的监控卡片" okText="保存">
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
  const keys = Object.keys(data)
  if (keys.length === 0) return <Typography.Text type="secondary">{emptyText || '暂无'}</Typography.Text>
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

function mergePairs(a: Record<string, number>, b: Record<string, number>) {
  const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]))
  const out: Record<string, number> = {}
  for (const k of keys) {
    const av = a[k] || 0, bv = b[k] || 0
    // display as A/I in the value by packing as decimal with A*100000+b, but here just join via label
    out[`${k} (A/I)`] = NaN
    out[`${k} 活跃`] = av
    out[`${k} 空闲`] = bv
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
