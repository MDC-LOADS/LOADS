import React from 'react'
import ReactECharts from 'echarts-for-react'

type Series = { name: string, data: [number, number][] }

export default function TimeSeriesChart({ series, title }: { series: Series[], title?: string }) {
  const option = {
    title: { text: title },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'time' },
    yAxis: { type: 'value', scale: true },
    dataZoom: [{ type: 'inside' }, { type: 'slider' }],
    series: series.map(s => ({ type: 'line', name: s.name, showSymbol: false, data: s.data }))
  }
  return <ReactECharts option={option} notMerge={true} style={{ height: 360 }} />
}
