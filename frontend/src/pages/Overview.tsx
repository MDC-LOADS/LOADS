import { Card, Col, Row, Statistic, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { getText } from '../api/client'

function parseMetric(text: string, name: string): number | undefined {
  const line = text.split('\n').find(l => l.includes(name) && !l.startsWith('#'))
  if (!line) return undefined
  const parts = line.trim().split(/\s+/)
  const v = parseFloat(parts[parts.length - 1])
  return isNaN(v) ? undefined : v
}

export default function Overview() {
  const { data: metricsText } = useQuery({
    queryKey: ['metrics','overview'],
    queryFn: () => getText('/api/metrics?q=tps,qps,latency,p95,storage,heap,session')
  })

  const tps = metricsText ? parseMetric(metricsText, 'tps') : undefined
  const qps = metricsText ? parseMetric(metricsText, 'qps') : undefined
  const p95 = metricsText ? parseMetric(metricsText, 'p95') : undefined
  const heap = metricsText ? parseMetric(metricsText, 'jvm_memory_used_bytes') : undefined
  const sessions = metricsText ? parseMetric(metricsText, 'session') : undefined

  return (
    <div>
      <Typography.Title level={3}>概览</Typography.Title>
      <Row gutter={[16,16]}>
        <Col span={4}><Card><Statistic title="写入 TPS" value={tps ?? 0} precision={2}/></Card></Col>
        <Col span={4}><Card><Statistic title="查询 QPS" value={qps ?? 0} precision={2}/></Card></Col>
        <Col span={4}><Card><Statistic title="P95 延迟(ms)" value={p95 ?? 0} precision={2}/></Card></Col>
        <Col span={6}><Card><Statistic title="JVM 堆内存(bytes)" value={heap ?? 0} /></Card></Col>
        <Col span={6}><Card><Statistic title="在线会话数" value={sessions ?? 0} /></Card></Col>
      </Row>
      <Typography.Paragraph className="mt-4 text-gray-500">
        以上指标来自本机 IoTDB Prometheus /metrics（可在 .env 配置提示）。
      </Typography.Paragraph>
    </div>
  )
}

