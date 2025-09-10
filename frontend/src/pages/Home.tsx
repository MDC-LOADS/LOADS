import { Card, Typography, Space, Button, Table, Tag, Badge } from 'antd'
import { Link } from 'react-router-dom'
import { useNodes } from '../context/NodeContext'

export default function Home() {
  const { nodes, statuses } = useNodes()
  return (
    <div>
      <div className="brand-wrap">
        <Typography.Title level={2} className="brand-title">CED-DB-LOADS</Typography.Title>
        <div className="brand-underline w-40" />
        <div className="particle p1" />
        <div className="particle p2" />
        <div className="particle p3" />
        <div className="particle p4" />
      </div>
      <Typography.Paragraph className="text-gray-600 mt-2">欢迎使用 CED DB Loads（云-边-端 时序管理与运维演示）。</Typography.Paragraph>

      <Space direction="vertical" style={{ width: '100%' }} size="large">
        <Card title="快速入口">
          <Space wrap>
            <Link to="/nodes"><Button type="primary" className="fancy-btn ripple-btn">节点信息</Button></Link>
            <Link to="/monitor"><Button className="fancy-btn ripple-btn">资源监控</Button></Link>
            <Link to="/coexec"><Button className="fancy-btn ripple-btn">协同执行</Button></Link>
            <Link to="/sql"><Button className="fancy-btn ripple-btn">SQL 工作台</Button></Link>
          </Space>
        </Card>

        <Card title="节点概览">
          <Table
            size="middle"
            rowKey="id"
            dataSource={nodes}
            pagination={{ pageSize: 8 }}
            rowClassName={() => 'node-row'}
            columns={[
              { title: '名称', dataIndex: 'name', key: 'name', width: 260,
                render: (v: string, r: any) => (
                  <Space>
                    <Badge status={statuses[r.id] ? 'success' : 'default'} />
                    <span style={{ fontWeight: 500 }}>{v || `${r.host}:${r.port}`}</span>
                    <Tag color={r.type === 'cloud' ? 'blue' : 'orange'}>{r.type === 'cloud' ? '云' : '边'}</Tag>
                  </Space>
                )
              },
              { title: 'IP', dataIndex: 'host', key: 'host', width: 180 },
              { title: '端口', dataIndex: 'port', key: 'port', width: 100 },
              { title: '状态', key: 'status', width: 120,
                render: (_: any, r: any) => (
                  <Tag color={statuses[r.id] ? 'green' : 'default'}>{statuses[r.id] ? '在线' : '离线'}</Tag>
                )
              },
              { title: '操作', key: 'ops', width: 160,
                render: (_: any, r: any) => (
                  <Space>
                    <Link to="/nodes">详情</Link>
                    <Link to="/sql">SQL</Link>
                  </Space>
                )
              },
            ]}
          />
        </Card>
      </Space>
    </div>
  )
}
