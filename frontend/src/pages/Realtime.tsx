import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Col, Form, List, Row, Select, Space, Typography, Tooltip } from 'antd'
import { getJson, postJson } from '../api/client'
import { useQuery } from '@tanstack/react-query'
import RealtimePanel from '../components/RealtimePanel'

type DevicesResp = { items: string[] }
type Panel = { id: string; device: string; metrics: string[]; createdAt: number }

export default function Realtime() {
  const [device, setDevice] = useState('root.demo.dev1')
  const [metrics, setMetrics] = useState<string[]>(['t1','t2','t3'])
  const { data: devices } = useQuery<DevicesResp>({ queryKey: ['devices'], queryFn: () => getJson('/api/metadata/devices?size=50') })

  const [panels, setPanels] = useState<Panel[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  // 持久化（防止切换路由后页面状态丢失）
  useEffect(() => {
    const raw = localStorage.getItem('ced-realtime-state')
    if (raw) {
      try {
        const st = JSON.parse(raw)
        if (st.device) setDevice(st.device)
        if (Array.isArray(st.metrics)) setMetrics(st.metrics)
        if (Array.isArray(st.panels)) setPanels(st.panels)
        if (st.activeId) setActiveId(st.activeId)
      } catch {}
    }
  }, [])

  useEffect(() => {
    const st = { device, metrics, panels, activeId }
    localStorage.setItem('ced-realtime-state', JSON.stringify(st))
  }, [device, metrics, panels, activeId])

  // 若没有选中面板而列表非空，默认选第一个
  useEffect(() => {
    if (!activeId && panels.length > 0) setActiveId(panels[0].id)
  }, [activeId, panels])
  const active = useMemo(() => panels.find(p => p.id === activeId) || null, [panels, activeId])

  const addPanel = () => {
    const id = `${device}-${Date.now()}`
    const p: Panel = { id, device, metrics: [...metrics], createdAt: Date.now() }
    setPanels(prev => [p, ...prev])
    setActiveId(id)
  }

  const removePanel = (id: string) => {
    setPanels(prev => prev.filter(p => p.id !== id))
    if (activeId === id) setActiveId(null)
  }

  return (
    <div>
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
          <Form.Item>
            <Space>
              <Button onClick={addPanel} type="primary">添加</Button>
              <SimulateButton device={device} metrics={metrics} />
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Row gutter={16} className="mt-4">
        <Col span={6}>
          <Card title="子页面列表">
            <List
              dataSource={panels}
              locale={{ emptyText: '暂无子页面，点击上方“添加”新建' }}
              renderItem={p => (
                <List.Item actions={[<a onClick={() => removePanel(p.id)}>删除</a>]}> 
                  <a onClick={() => setActiveId(p.id)}>
                    <div className="flex flex-col">
                      <span className="font-medium">{p.device}</span>
                      <span className="text-xs text-gray-500">{p.metrics.join(', ')}</span>
                    </div>
                  </a>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col span={18}>
          <Card title={active ? `实时曲线 - ${active.device}` : '请选择左侧子页面'}>
            {active ? <RealtimePanel key={active.id} panelId={active.id} device={active.device} metrics={active.metrics} /> : <Typography.Text type="secondary">无内容</Typography.Text>}
          </Card>
        </Col>
      </Row>
    </div>
  )
}

function SimulateButton({ device, metrics }: { device: string, metrics: string[] }) {
  const timerRef = useRef<number | null>(null)
  const endRef = useRef<number>(0)
  const startRef = useRef<number>(0)
  const [running, setRunning] = useState(false)
  const [remain, setRemain] = useState(0)

  const start = async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    const now = Date.now()
    startRef.current = now
    endRef.current = now + 60_000
    setRunning(true)
    setRemain(60)

    const tick = async () => {
      const tnow = Date.now()
      if (tnow > endRef.current) {
        if (timerRef.current) window.clearInterval(timerRef.current)
        timerRef.current = null
        setRunning(false)
        setRemain(0)
        return
      }
      const left = Math.max(0, Math.ceil((endRef.current - tnow) / 1000))
      setRemain(left)
      const v1 = (Math.sin(tnow/1000) * 100).toFixed(3)
      const v2 = (Math.cos(tnow/1000) * 50 + 50).toFixed(3)
      const v3 = ((tnow/1000 % 100) * 1.0).toFixed(3)
      const valuesAll = [v1, v2, v3]
      const rec = { device, timestamp: tnow, measurements: metrics, values: valuesAll.slice(0, metrics.length) }
      try { await postJson('/api/write/records', { records: [rec] }) } catch {}
    }

    await tick()
    timerRef.current = window.setInterval(tick, 1000)
  }

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current) }, [])

  const tooltip = (
    <div>
      <div>设备: {device}</div>
      <div>测点: {metrics.join(', ') || '-'}</div>
      {running ? (
        <div>模拟中，剩余约 {remain}s</div>
      ) : (
        <div>模拟时长: 60s，频率: 1条/秒</div>
      )}
    </div>
  )

  return (
    <Tooltip title={tooltip} placement="top">
      <Button onClick={start} loading={running}>
        {running ? `模拟进行中（${remain}s）` : '生成模拟数据（1分钟）'}
      </Button>
    </Tooltip>
  )
}
