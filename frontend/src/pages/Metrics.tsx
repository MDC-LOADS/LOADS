import { Card, Input, Space, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getText } from '../api/client'

export default function Metrics() {
  const [q, setQ] = useState('tps,qps,latency,jvm,session')
  const { data, refetch, isFetching } = useQuery({ queryKey: ['metrics', q], queryFn: () => getText(`/api/metrics?q=${encodeURIComponent(q)}`) })
  return (
    <div>
      <Typography.Title level={4}>监控指标（Prometheus /metrics 代理）</Typography.Title>
      <Space>
        <Input style={{ width: 360 }} value={q} onChange={e => setQ(e.target.value)} placeholder="关键字(逗号分隔)" />
        <a onClick={() => refetch()}>{isFetching ? '加载中...' : '刷新'}</a>
      </Space>
      <Card className="mt-4">
        <pre className="text-xs whitespace-pre-wrap">{data}</pre>
      </Card>
    </div>
  )
}

