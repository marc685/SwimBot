import React from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell,
} from 'recharts'
import { fmtMoney, CATEGORY_COLORS } from '../../api/client'

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{d.category}</div>
      <div>This month: {fmtMoney(d.this_month)}</div>
      {d.budget_limit && <div style={{ color: 'var(--text3)' }}>Budget: {fmtMoney(d.budget_limit)}</div>}
    </div>
  )
}

export default function CategoryBarChart({ data }) {
  if (!data || data.length === 0) return (
    <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)' }}>No data</div>
  )

  const top10 = [...data].sort((a, b) => b.this_month - a.this_month).slice(0, 10)

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={top10} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text3)' }} tickFormatter={v => `R${(v/1000).toFixed(1)}k`} />
        <YAxis type="category" dataKey="category" tick={{ fontSize: 11, fill: 'var(--text2)' }} width={130} />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="this_month" radius={[0, 4, 4, 0]}>
          {top10.map(entry => (
            <Cell
              key={entry.category}
              fill={entry.over_budget ? '#e53935' : entry.spike ? '#f57c00' : (CATEGORY_COLORS[entry.category] || '#2196f3')}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
