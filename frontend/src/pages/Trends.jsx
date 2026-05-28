import React, { useState, useEffect } from 'react'
import api, { fmtMoney, CATEGORY_COLORS } from '../api/client'
import TrendsChart from '../components/Charts/TrendsChart'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip,
} from 'recharts'

const Sparkline = ({ data, months }) => {
  const d = months.map((m, i) => ({ m, v: data[i] || 0 }))
  return (
    <ResponsiveContainer width={80} height={28}>
      <LineChart data={d} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
        <Line type="monotone" dataKey="v" stroke="var(--accent)" dot={false} strokeWidth={1.5} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export default function Trends() {
  const [monthly, setMonthly] = useState(null)
  const [movers, setMovers] = useState([])
  const [annual, setAnnual] = useState([])
  const [momData, setMomData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get('/trends/monthly', { params: { months: 12 } }),
      api.get('/trends/biggest-movers'),
      api.get('/trends/annual'),
      api.get('/trends/mom-change', { params: { months: 6 } }),
    ]).then(([m, mv, a, mom]) => {
      setMonthly(m.data)
      setMovers(mv.data)
      setAnnual(a.data)
      setMomData(mom.data)
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div className="loading-center"><div className="spinner" /><span>Loading trends…</span></div>
  )

  const fmtMonth = (ym) => {
    if (!ym) return ''
    const [y, m] = ym.split('-')
    return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString('en-ZA', { month: 'short', year: '2-digit' })
  }

  return (
    <div>
      <h1 className="page-title">Trends & Analysis</h1>

      {/* Stacked bar chart */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-title">Monthly Spend by Category (12 months)</div>
        {monthly && <TrendsChart months={monthly.months} categories={monthly.categories} />}
      </div>

      {/* Biggest movers */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-title">Biggest Movers (vs 3-month average)</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th style={{ textAlign: 'right' }}>Current Month</th>
                <th style={{ textAlign: 'right' }}>3-Mo Average</th>
                <th style={{ textAlign: 'right' }}>Change</th>
                <th style={{ textAlign: 'right' }}>% Change</th>
              </tr>
            </thead>
            <tbody>
              {movers.map(row => (
                <tr key={row.category}>
                  <td style={{ fontWeight: 500 }}>{row.category}</td>
                  <td style={{ textAlign: 'right' }}>{fmtMoney(row.current)}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{fmtMoney(row.avg_3month)}</td>
                  <td style={{ textAlign: 'right', color: row.change > 0 ? 'var(--red)' : 'var(--green)' }}>
                    {row.change > 0 ? '+' : ''}{fmtMoney(Math.abs(row.change))}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {row.pct_change !== 0 && (
                      <span className={`badge ${row.pct_change > 20 ? 'badge-red' : row.pct_change > 0 ? 'badge-amber' : 'badge-green'}`}>
                        {row.pct_change > 0 ? '+' : ''}{row.pct_change}%
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Month-over-month change table */}
      {momData && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="card-title">Month-over-Month Change</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  {momData.months.map(m => (
                    <th key={m} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{fmtMonth(m)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {momData.rows.map(row => (
                  <tr key={row.category}>
                    <td style={{ fontWeight: 500 }}>{row.category}</td>
                    {momData.months.map((m, i) => {
                      const val = row[m] || 0
                      const change = row[`${m}_change`]
                      const color = change == null ? 'var(--text2)'
                        : change > 20 ? 'var(--red)'
                        : change > 0 ? 'var(--amber)'
                        : change < -5 ? 'var(--green)'
                        : 'var(--text2)'
                      return (
                        <td key={m} style={{ textAlign: 'right', color }}>
                          {fmtMoney(val)}
                          {change != null && <div style={{ fontSize: '.7rem' }}>{change > 0 ? '+' : ''}{change}%</div>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Annual totals with sparklines */}
      <div className="card">
        <div className="card-title">Annual Totals (last 12 months)</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th style={{ textAlign: 'right' }}>Annual Total</th>
                <th style={{ textAlign: 'right' }}>Monthly Avg</th>
                <th>Trend</th>
              </tr>
            </thead>
            <tbody>
              {annual.map(row => (
                <tr key={row.category}>
                  <td style={{ fontWeight: 500 }}>
                    <span className="cat-dot" style={{ background: CATEGORY_COLORS[row.category] || '#9e9e9e' }} />
                    {row.category}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtMoney(row.annual_total)}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text2)' }}>
                    {fmtMoney(row.annual_total / 12)}
                  </td>
                  <td>
                    <Sparkline data={row.sparkline} months={row.months} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
