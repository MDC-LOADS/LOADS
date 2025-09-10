import React from 'react'
import { Button, Card, Col, Form, Input, InputNumber, Modal, Radio, Row, Space, message, Popconfirm, Tooltip, DatePicker } from 'antd'
import TimeSeriesChart from '../../components/TimeSeriesChart'
import { getJson, postJson } from '../../api/client'

type Monitor = {
  id: string
  nodeId: string
  name: string
  type: 'realtime'|'fixed'
  device: string
  measurement: string
  rangeMinutes?: number
  startMs?: number
  endMs?: number
}

export default function MonitorFlowPane({ nodeId }: { nodeId: string }) {
  const [items, setItems] = React.useState<Monitor[]>([])
  const [loading, setLoading] = React.useState(false)
  const [addOpen, setAddOpen] = React.useState(false)
  const [form] = Form.useForm()
  const typeWatch = Form.useWatch('type', form)
  const [dragId, setDragId] = React.useState<string | null>(null)
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null)
  const [simRun, setSimRun] = React.useState(false)
  const [simRemain, setSimRemain] = React.useState(0)

  const load = async () => {
    setLoading(true)
    try {
      const res = await getJson<{items: Monitor[]}>(`/api/monitors?nodeId=${encodeURIComponent(nodeId)}`)
      setItems(res.items || [])
    } catch (e:any) {
      message.error(e?.message || '加载监测对象失败')
    } finally { setLoading(false) }
  }
  React.useEffect(() => { load() }, [nodeId])

  const add = async () => {
    try {
      const v = await form.validateFields()
      const payload: Monitor = {
        id: '', nodeId,
        name: v.name,
        type: v.type,
        device: v.device,
        measurement: v.measurement,
        rangeMinutes: v.type === 'realtime' ? v.rangeMinutes : undefined,
        startMs: v.type === 'fixed' && v.startMs ? v.startMs.valueOf?.() ?? v.startMs : undefined,
        endMs: v.type === 'fixed' && v.endMs ? v.endMs.valueOf?.() ?? v.endMs : undefined,
      }
      const created = await postJson<Monitor>(`/api/monitors`, payload)
      setItems(prev => [created, ...prev])
      setAddOpen(false)
      form.resetFields()
    } catch (e:any) {
      if (e?.errorFields) return
      message.error(e?.message || '添加失败')
    }
  }

  const del = async (id: string) => {
    try {
      await fetch(`/api/monitors/${id}`, { method: 'DELETE' })
      setItems(prev => prev.filter(x => x.id !== id))
    } catch { message.error('删除失败') }
  }

  const reorder = async (newOrder: Monitor[]) => {
    setItems(newOrder)
    try { await postJson(`/api/monitors/reorder?nodeId=${encodeURIComponent(nodeId)}`, newOrder.map(x => x.id)) } catch {}
  }

  const onDragStart = (id: string) => setDragId(id)
  const onDropAt = (idx: number) => {
    if (!dragId) return
    const from = items.findIndex(i => i.id === dragId)
    if (from < 0) return
    const arr = items.slice()
    const [m] = arr.splice(from, 1)
    arr.splice(idx, 0, m)
    setHoverIdx(null)
    setDragId(null)
    reorder(arr)
  }

  const simulate = async (mon: Monitor) => {
    if (simRun) return
    setSimRun(true)
    const end = Date.now() + 60_000
    const tick = async () => {
      const now = Date.now()
      if (now >= end) { setSimRun(false); setSimRemain(0); return }
      setSimRemain(Math.ceil((end - now)/1000))
      const v = (Math.sin(now/1000)*100).toFixed(3)
      try {
        await postJson('/api/write/records', { records: [{ device: mon.device, timestamp: now, measurements: [mon.measurement], values: [v] }] })
      } catch {}
    }
    await tick()
    const h = window.setInterval(tick, 1000)
    window.setTimeout(() => { window.clearInterval(h); setSimRun(false); setSimRemain(0) }, 60_000)
  }

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <Button type="primary" onClick={() => setAddOpen(true)}>添加监测对象</Button>
        <Tooltip title={items.length ? `目标：${items[0].device}.${items[0].measurement}（1s/条，持续1分钟）` : '请先添加监测对象'}>
          <Button disabled={simRun || items.length === 0} onClick={() => simulate(items[0])}>
            {simRun ? `模拟数据流中 ${simRemain}s` : '模拟数据流（1分钟）'}
          </Button>
        </Tooltip>
      </Space>
      <Row gutter={[12,12]}>
        {items.map((m, idx) => (
          <Col span={24} key={m.id}>
            <div
              draggable
              onDragStart={() => onDragStart(m.id)}
              onDragOver={(e) => { e.preventDefault(); setHoverIdx(idx) }}
              onDrop={() => onDropAt(idx)}
              style={hoverIdx === idx ? { outline: '2px dashed #1677ff', borderRadius: 6 } : undefined}
            >
              <Card title={`${m.name} · ${m.device}.${m.measurement}`} extra={
                <Space>
                  <Popconfirm title="删除此监测对象？" onConfirm={() => del(m.id)}>
                    <a>删除</a>
                  </Popconfirm>
                </Space>
              }>
                <MonitorChart mon={m} />
              </Card>
            </div>
          </Col>
        ))}
      </Row>

      <Modal open={addOpen} onCancel={() => setAddOpen(false)} onOk={add} title="添加监测对象" okText="保存">
        <Form form={form} layout="vertical" initialValues={{ type: 'realtime', rangeMinutes: 10 }}
              onValuesChange={(chg, all) => {
                if (chg.type) {
                  if (chg.type === 'realtime') {
                    form.setFieldsValue({ startMs: undefined, endMs: undefined })
                  } else if (chg.type === 'fixed') {
                    form.setFieldsValue({ rangeMinutes: undefined })
                  }
                }
              }}
        >
          <Form.Item label="名称" name="name" rules={[{ required: true }]}>
            <Input placeholder="例如：设备A-温度监测" />
          </Form.Item>
          <Form.Item label="设备路径" name="device" rules={[{ required: true }]}>
            <Input placeholder="root.demo.dev1" />
          </Form.Item>
          <Form.Item label="测点/属性" name="measurement" rules={[{ required: true }]}>
            <Input placeholder="t1" />
          </Form.Item>
          <Form.Item label="方式" name="type">
            <Radio.Group>
              <Radio value="realtime">实时数据</Radio>
              <Radio value="fixed">固定时间段</Radio>
            </Radio.Group>
          </Form.Item>
          {typeWatch === 'realtime' ? (
            <Form.Item label="实时窗口（分钟）" name="rangeMinutes" rules={[{ required: true }]}>
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          ) : (
            <>
              <Form.Item label="开始时间" name="startMs" rules={[{ required: true }]}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item label="结束时间" name="endMs" rules={[{ required: true }]}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </div>
  )
}

function MonitorChart({ mon }: { mon: Monitor }) {
  const [series, setSeries] = React.useState<{ name: string, data: [number, number][] }[]>([])

  const fetchData = React.useCallback(async () => {
    const sql = mon.type === 'realtime'
      ? `select ${mon.measurement} from ${mon.device} where time > now() - ${mon.rangeMinutes || 10}m`
      : `select ${mon.measurement} from ${mon.device} where time >= ${mon.startMs || 0} and time <= ${mon.endMs || Date.now()}`
    try {
      const r = await postJson<any>('/api/query/sql', { sql })
      const points = (r.rows || []).map((row: string[]) => [parseInt(row[0]), parseFloat(row[1])]).filter((p:[number,number]) => !isNaN(p[1]))
      setSeries([{ name: `${mon.measurement}`, data: points as any }])
    } catch (e:any) {
      setSeries([])
    }
  }, [mon])

  React.useEffect(() => {
    fetchData()
    if (mon.type === 'realtime') {
      const t = window.setInterval(fetchData, 5000)
      return () => window.clearInterval(t)
    }
  }, [fetchData, mon.type])

  return <TimeSeriesChart series={series} />
}
