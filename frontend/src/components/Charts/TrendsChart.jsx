import React from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { fmtMoney, CATEGORY_COLORS } from '../../api/client'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  const [y, m] = label.split('-')
  const month = new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString('en-ZA', { month: 'short', year: '2-digit' })
  return (
    <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, maxWidth: 200 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{month}</div>
      {payload.map(p => p.value > 0 && (
        <div key={p.dataKey} style={{ color: p.fill, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>{p.dataKey}</span>
          <span>{fmtMoney(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

const xTickFormatter = (val) => {
  if (!val) return ''
  const [y, m] = val.split('-')
  return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString('en-ZA', { month: 'short' })
}

export default function TrendsChart({ months, categories }) {
  if (!months || months.length === 0) return null

  // Transform: [{month, categories: {cat: amt}}] → [{month, Cat1: amt, Cat2: amt, ...}]
  const data = months.map(row => {
    const entry = { month: row.month }
    for (const cat of categories) {
      entry[cat] = row.categories[cat] || 0
    }
    return entry
  })

  // Only show top categories by total to avoid legend clutter
  const catTotals = {}
  for (const cat of categories) {
    catTotals[cat] = months.reduce((s, r) => s + (r.categories[cat] || 0), 0)
  }
  const topCats = Object.entries(catTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([c]) => c)

  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text3)' }} tickFormatter={xTickFormatter} />
        <YAxis tick={{ fontSize: 11, fill: 'var(--text3)' }} tickFormatter={v => `R${(v/1000).toFixed(0)}k`} width={50} />
        <Tooltip content={<CustomTooltip />} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {topCats.map(cat => (
          <Bar key={cat} dataKey={cat} stackId="a" fill={CATEGORY_COLORS[cat] || '#9e9e9e'} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
