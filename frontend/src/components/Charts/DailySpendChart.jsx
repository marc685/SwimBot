import React from 'react'
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { fmtMoney } from '../../api/client'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  const [y, m, d] = label.split('-')
  return (
    <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{`${d}/${m}/${y}`}</div>
      {payload.map(p => (
        <div key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {fmtMoney(p.value)}
        </div>
      ))}
    </div>
  )
}

export default function DailySpendChart({ data }) {
  if (!data || data.length === 0) return (
    <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)' }}>
      No data
    </div>
  )

  const formatted = data.map(d => ({
    ...d,
    day: d.date.split('-')[2],
  }))

  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={formatted} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text3)' }} />
        <YAxis tick={{ fontSize: 11, fill: 'var(--text3)' }} tickFormatter={v => `R${(v/1000).toFixed(0)}k`} width={50} />
        <Tooltip content={<CustomTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="daily" name="Daily spend" fill="#90caf9" radius={[3,3,0,0]} />
        <Line dataKey="cumulative" name="Cumulative" stroke="#2196f3" strokeWidth={2} dot={false} />
        <Line dataKey="budget_burn" name="Budget line" stroke="#f44336" strokeWidth={1.5} strokeDasharray="5 5" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
