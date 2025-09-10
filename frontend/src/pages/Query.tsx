import { useEffect, useMemo, useState } from 'react'
import { Button, Card, Col, Form, InputNumber, Row, Select, Space, message } from 'antd'
import { useMutation, useQuery } from '@tanstack/react-query'
import { getJson, postJson } from '../api/client'
import TimeSeriesChart from '../components/TimeSeriesChart'

type DevicesResp = { items: string[] }
type SqlResp = { columns: string[]; rows: string[][]; elapsedMs: number }

function loadResult(): SqlResp | null {
  try { const raw = localStorage.getItem('ced-query-result'); return raw ? JSON.parse(raw) : null } catch { return null }
}
function saveResult(r: SqlResp | null) {
  try { if (r) localStorage.setItem('ced-query-result', JSON.stringify(r)) } catch {}
}

export default function QueryPage() {
  const [device, setDevice] = useState('root.demo.dev1')
  const [metrics, setMetrics] = useState<string[]>(['t1','t2','t3'])
  const [range, setRange] = useState('10m')
  const [customMinutes, setCustomMinutes] = useState<number | null>(null)

  const { data: devices } = useQuery<DevicesResp>({
    queryKey: ['devices'],
    queryFn: () => getJson('/api/metadata/devices?size=50')
  })

  // 持久化查询页基础状态，切换路由不丢失
  useEffect(() => {
    const raw = localStorage.getItem('ced-query-state')
    if (raw) {
      try {
        const st = JSON.parse(raw)
        if (st.device) setDevice(st.device)
        if (Array.isArray(st.metrics)) setMetrics(st.metrics)
        if (typeof st.range === 'string') setRange(st.range)
        if (typeof st.customMinutes === 'number') setCustomMinutes(st.customMinutes)
      } catch {}
    }
  }, [])

  useEffect(() => {
    const st = { device, metrics, range, customMinutes }
    localStorage.setItem('ced-query-state', JSON.stringify(st))
  }, [device, metrics, range, customMinutes])

  const effectiveRange = useMemo(() => customMinutes && customMinutes > 0 ? `${customMinutes}m` : range, [customMinutes, range])
  const sql = `select ${metrics.join(',')} from ${device} where time > now() - ${effectiveRange}`
  const [result, setResult] = useState<SqlResp | null>(() => loadResult())

  const query = useMutation<SqlResp, Error, void>({
    mutationFn: async () => postJson('/api/query/sql', { sql }),
    onSuccess: (data) => { setResult(data); saveResult(data) }
  })

  const rows = result?.rows || []
  const columns = result?.columns || []
  const series = metrics.map((m, mi) => ({
    name: m,
    data: rows.map(r => [parseInt(r[0]), parseFloat(r[mi+1])]).filter(v => !isNaN(v[1])) as [number, number][]
  }))

  const exportCsv = () => {
    const header = columns.join(',')
    const body = rows.map(r => r.join(',')).join('\n')
    const blob = new Blob([header + '\n' + body], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'result.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const insertSample = async () => {
    // 生成前一天到现在，每30秒一个点
    const end = Date.now()
    const start = end - 24 * 60 * 60 * 1000
    const step = 30 * 1000
    const recs: any[] = []
    for (let ts = start; ts <= end; ts += step) {
      const t = (ts - start) / step
      const values = [
        (Math.sin(t/10) * 100).toFixed(3),
        (Math.cos(t/10) * 50 + 50).toFixed(3),
        ((t % 100) * 1.0).toFixed(3),
      ]
      recs.push({ device, timestamp: ts, measurements: metrics, values: values.slice(0, metrics.length) })
    }
    // 分批提交，避免请求过大
    const BATCH = 200
    const total = recs.length
    let sent = 0
    message.loading({ content: `写入样例中...`, key: 'seed', duration: 0 })
    while (sent < total) {
      const chunk = recs.slice(sent, sent + BATCH)
      await postJson('/api/write/records', { records: chunk })
      sent += chunk.length
      message.loading({ content: `写入样例中 ${Math.min(sent, total)}/${total}`, key: 'seed', duration: 0 })
    }
    message.success({ content: `样例写入完成，共 ${total} 点`, key: 'seed' })
  }

  return (
    <div>
      <Row gutter={[16,16]}>
        <Col span={24}>
          <Card>
            <Form layout="inline">
              <Form.Item label="设备">
                <Select style={{ minWidth: 260 }} value={device} onChange={setDevice} showSearch
                        options={(devices?.items || []).map(d => ({ value: d, label: d }))} />
              </Form.Item>
              <Form.Item label="测点">
                <Select mode="multiple" style={{ minWidth: 240 }} value={metrics} onChange={setMetrics}
                        options={['t1','t2','t3'].map(d => ({ value: d, label: d }))} />
              </Form.Item>
              <Form.Item label="区间">
                <Space>
                  <Select value={range} onChange={setRange} options={[{value:'10m'},{value:'1h'},{value:'24h'}]} />
                  <span>自定义(分钟)</span>
                  <InputNumber min={1} value={customMinutes ?? undefined} onChange={v => setCustomMinutes(v ?? null)} />
                </Space>
              </Form.Item>
              <Form.Item>
                <Space>
                  <Button type="primary" onClick={() => query.mutate()}>查询</Button>
                  <Button onClick={exportCsv} disabled={!rows.length}>导出 CSV</Button>
                  <Button onClick={insertSample}>一键插入样例</Button>
                </Space>
              </Form.Item>
            </Form>
          </Card>
        </Col>
        <Col span={24}>
          <Card title={`SQL: ${sql}`} extra={<span>{result ? `耗时 ${result.elapsedMs} ms` : ''}</span>}>
            <TimeSeriesChart title="时序曲线" series={series} />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
