import { Badge, Button, Collapse, Form, Input, InputNumber, List, Modal, Typography, Tag, Popconfirm, Tooltip, message } from 'antd'
import { CloudOutlined, BranchesOutlined, PlusOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons'
import React from 'react'
import { NodeInfo, useNodes } from '../context/NodeContext'

type SubKeyNode = 'data'|'sql'|'conf'
type SubKeyMonitor = 'flow'|'load'
export default function NodeSidebar({ onSelect, onSubSelect, subMenu = 'node' }: { onSelect?: (n: NodeInfo) => void; onSubSelect?: (key: any) => void; subMenu?: 'node'|'monitor' }) {
  const { nodes, selectedId, setSelectedId, addNode, statuses, reorder, deleteNode, updateNode } = useNodes()
  const [kw, setKw] = React.useState('')
  const clouds = nodes.filter(n => n.type === 'cloud' && match(n, kw))
  const edges = nodes.filter(n => n.type === 'edge' && match(n, kw))

  const [modalOpen, setModalOpen] = React.useState<null | 'cloud' | 'edge'>(null)
  const [form] = Form.useForm()
  const [editNode, setEditNode] = React.useState<NodeInfo | null>(null)
  const [editForm] = Form.useForm()

  const submit = async () => {
    const v = await form.validateFields()
    const created = await addNode({ ...v, type: modalOpen! })
    setModalOpen(null)
    form.resetFields()
    setSelectedId(created.id)
    onSelect?.(created)
  }

  const submitEdit = async () => {
    if (!editNode) return
    const v = await editForm.validateFields()
    await updateNode(editNode.id, v)
    message.success('节点已更新')
    setEditNode(null)
  }

  const [dragging, setDragging] = React.useState<{ id: string; from: 'cloud'|'edge' } | null>(null)
  const [hover, setHover] = React.useState<{ type: 'cloud'|'edge'; index: number } | null>(null)
  const [groupHover, setGroupHover] = React.useState<'cloud'|'edge'|null>(null)

  const onDragStart = (e: React.DragEvent, n: NodeInfo) => {
    setDragging({ id: n.id, from: (n.type as any) })
    e.dataTransfer.effectAllowed = 'move'
  }
  const onDropList = async (target: 'cloud'|'edge') => {
    if (!dragging) return
    const typeChanges: Record<string,string> = {}
    if (dragging.from !== target) typeChanges[dragging.id] = target
    // 将拖拽的节点放到目标组末尾，保持其他顺序
    const others = nodes.filter(n => n.id !== dragging.id)
    const newOrder = others.map(n => n.id)
    // 在目标组最后插入该 id：找到目标组最后一个 id 的位置+1
    let insertIdx = newOrder.length
    if (hover && hover.type === target) {
      // 定位到目标索引前
      const targetList = others.filter(n => n.type === target)
      const targetIdAtIndex = targetList[hover.index]?.id
      if (targetIdAtIndex) insertIdx = newOrder.indexOf(targetIdAtIndex)
    } else {
      const targetIds = others.filter(n => n.type === target).map(n => n.id)
      if (targetIds.length) {
        const lastId = targetIds[targetIds.length - 1]
        insertIdx = newOrder.indexOf(lastId) + 1
      }
    }
    newOrder.splice(insertIdx, 0, dragging.id)
    await reorder(newOrder, typeChanges)
    setDragging(null)
    setHover(null)
  }

  const renderList = (title: string, data: NodeInfo[], type: 'cloud'|'edge') => (
    <div style={{ marginBottom: 8 }}>
      <div
        onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setGroupHover(type) }}
        onDragLeave={() => setGroupHover(null)}
        onDrop={() => { onDropList(type); setGroupHover(null) }}
        style={groupHover === type ? { outline: '2px dashed #1677ff', borderRadius: 4 } : undefined}
      >
        <List
          size="small"
          dataSource={data}
          locale={{ emptyText: '暂无' }}
          renderItem={(n, idx) => (
            <List.Item
              draggable
              onDragStart={(e) => onDragStart(e, n)}
              onDragOver={(e) => { e.preventDefault(); setHover({ type, index: idx }) }}
              onDrop={(e) => { e.preventDefault(); setHover({ type, index: idx }); onDropList(type) }}
              style={{
                ...(hover && hover.type === type && hover.index === idx ? { borderTop: '2px solid #1677ff' } : {}),
                ...(selectedId === n.id ? { background: '#e6f4ff', borderLeft: '3px solid #1677ff', borderRadius: 4 } : {}),
                ...(!statuses[n.id] ? { background: selectedId === n.id ? '#e6f4ff' : '#fafafa', borderRadius: 4 } : {}),
              }}
            >
              <div style={{ width: '100%' }}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => { setSelectedId(n.id); onSelect?.(n) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(n.id); onSelect?.(n) } }}
                  style={{ display: 'block', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Badge status={statuses[n.id] ? 'success' : 'default'} />
                      <span style={{ fontWeight: 500, color: statuses[n.id] ? '#262626' : '#8c8c8c' }}>{n.name || `${n.host}:${n.port}`}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Tag color={statuses[n.id] ? 'green' : 'default'} style={{ margin: 0, lineHeight: '20px', height: 22 }}>
                        {statuses[n.id] ? '在线' : '离线'}
                      </Tag>
                      <Tooltip title="编辑节点">
                        <a onClick={(e)=>{ e.preventDefault(); setEditNode(n); editForm.setFieldsValue({ name: n.name, host: n.host, port: n.port, username: n.username, password: n.password, promUrl: (n as any).promUrl }) }} aria-label="编辑节点">
                          <EditOutlined />
                        </a>
                      </Tooltip>
                      <Popconfirm title="确认删除该节点？" okText="删除" okButtonProps={{ danger: true }} cancelText="取消"
                                  onConfirm={async (e) => { e?.preventDefault(); try { await deleteNode(n.id); message.success('已删除') } catch(err:any){ message.error(err?.message||'删除失败') } }} onCancel={(e)=>e?.preventDefault()}>
                        <a onClick={(e)=>e.preventDefault()} style={{ color: '#ff4d4f' }} aria-label="删除节点"><DeleteOutlined /></a>
                      </Popconfirm>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: statuses[n.id] ? '#8c8c8c' : '#bfbfbf', paddingLeft: 18 }}>{n.host}:{n.port}</div>
                </div>
                {selectedId === n.id && (
                  <div style={{ marginTop: 8, paddingLeft: 18 }}>
                    {subMenu === 'node' ? (
                      <>
                        <div><a onClick={() => onSubSelect?.('data' as SubKeyNode)}>数据管理</a></div>
                        <div><a onClick={() => onSubSelect?.('sql' as SubKeyNode)}>SQL 操作</a></div>
                        <div><a onClick={() => onSubSelect?.('conf' as SubKeyNode)}>节点配置</a></div>
                      </>
                    ) : (
                      <>
                        <div><a onClick={() => onSubSelect?.('flow' as SubKeyMonitor)}>监测数据流</a></div>
                        <div><a onClick={() => onSubSelect?.('load' as SubKeyMonitor)}>资源负载</a></div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </List.Item>
          )}
        />
      </div>
    </div>
  )

  return (
    <div>
      <Input.Search allowClear placeholder="搜索名称或IP" style={{ marginBottom: 8 }} onChange={e => setKw(e.target.value)} />
      <Collapse size="small" defaultActiveKey={["cloud","edge"]} bordered={false}>
        <Collapse.Panel key="cloud" header={<span><CloudOutlined /> 云（{clouds.length}）</span>} extra={<a onClick={(e)=>{e.stopPropagation(); setModalOpen('cloud')}}><PlusOutlined /></a>}>
          {renderList('云', clouds, 'cloud')}
        </Collapse.Panel>
        <Collapse.Panel key="edge" header={<span><BranchesOutlined /> 边（{edges.length}）</span>} extra={<a onClick={(e)=>{e.stopPropagation(); setModalOpen('edge')}}><PlusOutlined /></a>}>
          {renderList('边', edges, 'edge')}
        </Collapse.Panel>
      </Collapse>

      <Modal open={!!modalOpen} onCancel={() => setModalOpen(null)} onOk={submit} title={`增加${modalOpen === 'cloud' ? '云' : '边'}节点`} okText="保存">
        <Form form={form} layout="vertical">
          <Form.Item label="名称" name="name" rules={[{ required: true }]}>
            <Input placeholder="节点信息1" />
          </Form.Item>
          <Form.Item label="IP" name="host" rules={[{ required: true }]}>
            <Input placeholder="127.0.0.1" />
          </Form.Item>
          <Form.Item label="端口" name="port" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} placeholder={6667} />
          </Form.Item>
          <Form.Item label="账号" name="username" rules={[{ required: true }]}>
            <Input placeholder="root" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true }]}>
            <Input.Password placeholder="root" />
          </Form.Item>
          <Form.Item label="Prometheus /metrics 地址 (可选)" name="promUrl">
            <Input placeholder="http://127.0.0.1:9091/metrics" />
          </Form.Item>
        </Form>
      </Modal>
      <Modal open={!!editNode} onCancel={() => setEditNode(null)} onOk={submitEdit} title="编辑节点" okText="保存修改">
        <Form form={editForm} layout="vertical">
          <Form.Item label="名称" name="name" rules={[{ required: true }]}>
            <Input placeholder="节点信息1" />
          </Form.Item>
          <Form.Item label="IP" name="host" rules={[{ required: true }]}>
            <Input placeholder="127.0.0.1" />
          </Form.Item>
          <Form.Item label="端口" name="port" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} placeholder={6667} />
          </Form.Item>
          <Form.Item label="账号" name="username" rules={[{ required: true }]}>
            <Input placeholder="root" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true }]}>
            <Input.Password placeholder="root" />
          </Form.Item>
          <Form.Item label="Prometheus /metrics 地址 (可选)" name="promUrl">
            <Input placeholder="http://127.0.0.1:9091/metrics" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

function match(n: NodeInfo, kw: string) {
  if (!kw) return true
  const t = kw.toLowerCase()
  return (n.name || '').toLowerCase().includes(t) || (n.host || '').toLowerCase().includes(t)
}
