import { Card, Col, List, Row, Typography } from 'antd'
import React from 'react'
import CloudEdgeGraph from '../components/CloudEdgeGraph'

export default function CoExecutionPage() {
  const [active, setActive] = React.useState<'arch'|'query'>('arch')
  const items = [
    { key: 'arch', label: '云边端架构' },
    { key: 'query', label: '协同查询' },
  ]
  return (
    <Row gutter={16}>
      <Col span={6}>
        <Card title="协同执行">
          <List
            dataSource={items}
            renderItem={(it) => (
              <List.Item className={active === it.key ? 'bg-blue-50' : ''}>
                <a onClick={() => setActive(it.key as any)}>{it.label}</a>
              </List.Item>
            )}
          />
        </Card>
      </Col>
      <Col span={18}>
        <Card title={active === 'arch' ? '云边端架构' : '协同查询'}>
          {active === 'arch' ? (
            <CloudEdgeGraph />
          ) : (
            <Typography.Text type="secondary">（暂未实现）</Typography.Text>
          )}
        </Card>
      </Col>
    </Row>
  )
}
