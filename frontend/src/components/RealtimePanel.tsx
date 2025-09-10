import { useEffect, useMemo, useRef, useState } from 'react'
import SockJS from 'sockjs-client'
import { Client } from '@stomp/stompjs'
import TimeSeriesChart from './TimeSeriesChart'
import { API_BASE } from '../api/client'

export default function RealtimePanel({ panelId, device, metrics }: { panelId: string, device: string, metrics: string[] }) {
  const [points, setPoints] = useState<{ ts: number; [k: string]: any }[]>([])
  const stompRef = useRef<Client | null>(null)

  // 恢复缓存的点集（避免切换路由或子页面后丢失）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`ced-realtime-points-${panelId}`)
      if (raw) setPoints(JSON.parse(raw))
    } catch {}
  }, [panelId])

  useEffect(() => {
    const sock = new SockJS(`${API_BASE}/ws`)
    const client = new Client({ webSocketFactory: () => sock as any, reconnectDelay: 2000 })
    client.onConnect = () => {
      client.subscribe(`/topic/realtime/${device}`, msg => {
        const list = JSON.parse(msg.body)
        setPoints(prev => {
          const merged = [...prev, ...list].slice(-5000)
          try { localStorage.setItem(`ced-realtime-points-${panelId}`, JSON.stringify(merged)) } catch {}
          return merged
        })
      })
    }
    client.activate()
    stompRef.current = client
    return () => { client.deactivate() }
  }, [panelId, device])

  const series = useMemo(() => metrics.map(m => ({
    name: m,
    data: points.map(p => [p.ts, parseFloat(p[m])]).filter(v => !isNaN(v[1])) as [number, number][]
  })), [metrics, points])

  return <TimeSeriesChart series={series} />
}
