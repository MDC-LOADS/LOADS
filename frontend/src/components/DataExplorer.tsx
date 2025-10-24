import { Card, Col, Row, Table, Tree, Typography, Space, Select, InputNumber, Button, message } from 'antd'
import React from 'react'
import { DatabaseOutlined, AppstoreOutlined, DotChartOutlined } from '@ant-design/icons'
import { postJson } from '../api/client'
import { useI18n } from '../context/LangContext'

type SqlResp = { columns: string[]; rows: string[][] }

type DevicesByDb = Record<string, string[]>
type MeasuresByDev = Record<string, string[]>

export default function DataExplorer({ nodeLabel }: { nodeLabel?: string }) {
  const { t } = useI18n()
  const [dbs, setDbs] = React.useState<string[]>([])
  const [devicesByDb, setDevicesByDb] = React.useState<DevicesByDb>({})
  const [measuresByDev, setMeasuresByDev] = React.useState<MeasuresByDev>({})
  const [rows, setRows] = React.useState<string[][]>([])
  const [columns, setColumns] = React.useState<string[]>([])

  const [curDev, setCurDev] = React.useState<string | null>(null)
  const [curMea, setCurMea] = React.useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = React.useState<string[]>([])

  // 时间范围控制（默认 10m，可自定义分钟）
  const [range, setRange] = React.useState<string>('10m')
  const [customMin, setCustomMin] = React.useState<number | null>(null)
  const effRange = (customMin && customMin > 0) ? `${customMin}m` : range

  const run = async (sql: string): Promise<SqlResp> => postJson('/api/query/sql', { sql })

  const loadDbs = async () => {
    try {
      const r = await run('SHOW DATABASES')
      const list = r.rows.map(r => r[1] || r[0]).filter(Boolean)
      setDbs(list)
    } catch (e:any) {
      message.error(typeof e?.message === 'string' ? e.message : '加载库列表失败')
      setDbs([])
      setCurDev(null); setCurMea(null); setRows([]); setColumns([])
    }
  }

  React.useEffect(() => { loadDbs() }, [])

  const ensureDevices = async (db: string) => {
    if (devicesByDb[db]) return
    try {
      const r = await run(`SHOW DEVICES ${db}.*`)
      const list = r.rows.map(r => r[1] || r[0]).filter(Boolean)
      setDevicesByDb(prev => ({ ...prev, [db]: list }))
    } catch (e:any) {
      message.error(typeof e?.message === 'string' ? e.message : '加载设备失败')
    }
  }

  const ensureMeasures = async (dev: string) => {
    if (measuresByDev[dev]) return
    try {
      const r = await run(`SHOW TIMESERIES ${dev}.*`)
      const list = r.rows.map(r => r[1] || r[0]).map(s => (s || '').split('.').pop()!).filter(Boolean)
      const unique = Array.from(new Set(list))
      setMeasuresByDev(prev => ({ ...prev, [dev]: unique }))
    } catch (e:any) {
      message.error(typeof e?.message === 'string' ? e.message : '加载测点失败')
    }
  }

  const onSelectTree = async (keys: any, info: any) => {
    const key: string = info.node?.key
    if (!key) return
    if (key.startsWith('db:')) {
      const db = key.slice(3)
      await ensureDevices(db)
      setExpandedKeys(prev => prev.includes(key) ? prev : [...prev, key])
    } else if (key.startsWith('dev:')) {
      const dev = key.slice(4)
      setCurDev(dev); setCurMea(null); setRows([]); setColumns([])
      await ensureMeasures(dev)
      setExpandedKeys(prev => prev.includes(key) ? prev : [...prev, key])
    } else if (key.startsWith('mea:')) {
      const [dev, m] = key.slice(4).split('|')
      setCurDev(dev); setCurMea(m)
      // 默认查询全部数据（不限定时间范围），提升可见性
      const r = await run(`select ${m} from ${dev} limit 1000`)
      setColumns(r.columns)
      setRows(r.rows)
    }
  }

  const fetchMeaData = async (dev: string, m: string) => {
    try {
      const r = await run(`select ${m} from ${dev} where time > now() - ${effRange} limit 1000`)
      setColumns(r.columns)
      setRows(r.rows)
    } catch (e:any) {
      message.error(typeof e?.message === 'string' ? e.message : t('查询失败','Failed to query'))
      setRows([])
    }
  }

  const treeData = dbs.map(db => ({
    title: <span style={{ color: '#1677ff' }}><DatabaseOutlined /> {db}</span>,
    key: `db:${db}`,
    children: (devicesByDb[db] || []).map(dev => ({
      title: <span style={{ color: '#722ed1' }}><AppstoreOutlined /> {dev}</span>,
      key: `dev:${dev}`,
      children: (measuresByDev[dev] || []).map(m => ({
        title: <span style={{ color: '#389e0d' }}><DotChartOutlined /> {m}</span>,
        key: `mea:${dev}|${m}`,
        isLeaf: true,
      }))
    }))
  }))

  return (
    <Row gutter={16}>
      <Col span={7}>
        <Card title={nodeLabel ? `${t('数据管理','Data Management')}`: t('数据管理','Data Management')}>
          <Tree
            treeData={treeData as any}
            onSelect={onSelectTree}
            expandedKeys={expandedKeys}
            onExpand={(keys, info) => {
              const key: string = (info.node as any)?.key
              if (key?.startsWith('db:')) ensureDevices(key.slice(3))
              if (key?.startsWith('dev:')) ensureMeasures(key.slice(4))
              setExpandedKeys(keys as string[])
            }}
          />
        </Card>
      </Col>
      <Col span={16}>
        <Card title={curDev && curMea ? `${t('属性数据','Tags Data')} (${curDev}.${curMea})` : t('属性数据','Tags Data')}>
          <Space style={{ display: 'flex',alignItems: 'center',gap: 8,flexWrap: 'nowrap',whiteSpace: 'nowrap',marginBottom: 3 }}>
            <span>{t('时间范围','Time Range')}</span>
            <Select value={range} onChange={setRange} style={{ width: 120 }}
                    options={[{value:'10m',label:t('10分钟','10 min')},{value:'1h',label:t('1小时','1 h')},{value:'24h',label:t('24小时','24 h')}]} />
            <span>{t('自定义(分钟)','Custom (min)')}</span>
            <InputNumber min={1} value={customMin ?? undefined} onChange={(v)=>setCustomMin(v ?? null)} style={{ width: 110 }} />
            <Button type="primary" disabled={!curDev || !curMea} onClick={() => fetchMeaData(curDev!, curMea!)}>{t('查询','Query')}</Button>
            <Button disabled={!rows.length} onClick={() => exportCsv(columns, rows)}>{t('导出 CSV','Export CSV')}</Button>
          </Space>
          {rows.length ? (
            <Table size="small" pagination={{ pageSize: 20, showSizeChanger: true }}
                   columns={columns.map((c,i) => ({ title: c, dataIndex: i })) as any}
                   dataSource={rows.map((r,i) => ({ key: i, ...Object.fromEntries(r.map((v,idx)=>[idx,v])) })) as any} />
          ) : <Typography.Text type="secondary">{t('请选择测点并点击查询','Please select a measuring point and click Query')}</Typography.Text>}
        </Card>
      </Col>
    </Row>
  )
}

function exportCsv(columns: string[], rows: string[][]) {
  const header = columns.join(',')
  const body = rows.map(r => r.join(',')).join('\n')
  const blob = new Blob([header + '\n' + body], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'data.csv'
  a.click()
  URL.revokeObjectURL(url)
}
