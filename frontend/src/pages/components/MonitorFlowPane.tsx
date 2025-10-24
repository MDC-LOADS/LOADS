import React from 'react'
import { Button, Card, Col, Form, Input, InputNumber, Modal, Radio, Row, Space, message, Popconfirm, Tooltip, DatePicker } from 'antd'
import TimeSeriesChart from '../../components/TimeSeriesChart'
import { getJson, postJson } from '../../api/client'
import { useI18n } from '../../context/LangContext'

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
  const { t } = useI18n()

  const load = async () => {
    setLoading(true)
    try {
      const res = await getJson<{items: Monitor[]}>(`/api/monitors?nodeId=${encodeURIComponent(nodeId)}`)
      setItems(res.items || [])
    } catch (e:any) {
      message.error(e?.message || t('加载监测对象失败', 'Failed to load monitor items'))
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
      message.error(e?.message || t('添加失败', 'Failed to add monitor'))
    }
  }

  const del = async (id: string) => {
    try {
      await fetch(`/api/monitors/${id}`, { method: 'DELETE' })
      setItems(prev => prev.filter(x => x.id !== id))
    } catch { message.error(t('删除失败', 'Delete failed')) }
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
        <Button type="primary" onClick={() => setAddOpen(true)}>{t('添加监测对象', 'Add monitor')}</Button>
        <Tooltip title={items.length ? t('目标：{device}.{measurement}（1s/条，持续1分钟）', 'Target: {device}.{measurement} (1s interval, 1 min)').replace('{device}', items[0].device).replace('{measurement}', items[0].measurement) : t('请先添加监测对象', 'Add a monitor first')}>
          <Button disabled={simRun || items.length === 0} onClick={() => simulate(items[0])}>
            {simRun ? t('模拟数据流中 {sec}s', 'Simulating data flow {sec}s').replace('{sec}', String(simRemain)) : t('模拟数据流（1分钟）', 'Simulate data flow (1 min)')}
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
                  <Popconfirm title={t('删除此监测对象？', 'Delete this monitor?')} onConfirm={() => del(m.id)}>
                    <a>{t('删除', 'Delete')}</a>
                  </Popconfirm>
                </Space>
              }>
                <MonitorChart mon={m} />
              </Card>
            </div>
          </Col>
        ))}
      </Row>

      <Modal open={addOpen} onCancel={() => setAddOpen(false)} onOk={add} title={t('添加监测对象', 'Add monitor')} okText={t('保存', 'Save')}>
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
          <Form.Item label={t('名称', 'Name')} name="name" rules={[{ required: true, message: t('请输入监测名称', 'Please enter monitor name') }]}>
            <Input placeholder={t('例如：设备A-温度监测', 'eg. DeviceA-Temperature')} />
          </Form.Item>
          <Form.Item label={t('设备路径', 'Device path')} name="device" rules={[{ required: true, message: t('请输入设备路径', 'Please enter device path') }]}>
            <Input placeholder="root.demo.dev1" />
          </Form.Item>
          <Form.Item label={t('测点/属性', 'Measurement')} name="measurement" rules={[{ required: true, message: t('请输入测点或属性', 'Please enter measurement') }]}>
            <Input placeholder="t1" />
          </Form.Item>
          <Form.Item label={t('方式', 'Mode')} name="type">
            <Radio.Group>
              <Radio value="realtime">{t('实时数据', 'Realtime')}</Radio>
              <Radio value="fixed">{t('固定时间段', 'Fixed range')}</Radio>
            </Radio.Group>
          </Form.Item>
          {typeWatch === 'realtime' ? (
            <Form.Item label={t('实时窗口（分钟）', 'Realtime window (minutes)')} name="rangeMinutes" rules={[{ required: true, message: t('请输入时间窗口', 'Please enter window size') }]}>
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          ) : (
            <>
              <Form.Item label={t('开始时间', 'Start time')} name="startMs" rules={[{ required: true, message: t('请选择开始时间', 'Please select start time') }]}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item label={t('结束时间', 'End time')} name="endMs" rules={[{ required: true, message: t('请选择结束时间', 'Please select end time') }]}>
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
