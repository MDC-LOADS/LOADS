import { Card, Col, Row, Typography } from 'antd'
import NodeSidebar from '../components/NodeSidebar'
import { useNodes } from '../context/NodeContext'
import React from 'react'
import MonitorFlowPane from './components/MonitorFlowPane'
import ResourceLoadPane from './components/ResourceLoadPane'

export default function ResourceMonitorPage() {
  const { nodes, selectedId } = useNodes()
  const current = nodes.find(n => n.id === selectedId) || null
  const [sub, setSub] = React.useState<'flow'|'load'|null>(null)
  return (
    <Row gutter={16}>
      <Col span={6}><Card><NodeSidebar subMenu="monitor" onSubSelect={(k) => setSub(k)} /></Card></Col>
      <Col span={18}>
        <Card title="资源监控">
          {!current ? (
            <Typography.Text type="secondary">请选择或新增节点</Typography.Text>
          ) : (!sub ? (
            <Typography.Text type="secondary">请选择左侧“监测数据流”或“资源负载”</Typography.Text>
          ) : sub === 'flow' ? (
            <MonitorFlowPane nodeId={current.id} />
          ) : (
            <ResourceLoadPane nodeId={current.id} />
          ))}
        </Card>
      </Col>
    </Row>
  )
}
