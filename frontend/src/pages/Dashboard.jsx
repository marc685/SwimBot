import React, { useState, useEffect } from 'react'
import api, { fmtMoney, monthLabel } from '../api/client'
import AlertPanel from '../components/AlertPanel'
import BalanceTracker from '../components/BalanceTracker'
import CategoryBreakdown from '../components/CategoryBreakdown'
import DailySpendChart from '../components/Charts/DailySpendChart'
import CategoryBarChart from '../components/Charts/CategoryBarChart'

export default function Dashboard({ month }) {
  const [summary, setSummary] = useState(null)
  const [breakdown, setBreakdown] = useState([])
  const [daily, setDaily] = useState([])
  const [merchants, setMerchants] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get('/dashboard/summary', { params: { month } }),
      api.get('/dashboard/category-breakdown', { params: { month } }),
      api.get('/dashboard/daily-spend', { params: { month } }),
      api.get('/dashboard/top-merchants', { params: { month } }),
    ]).then(([s, b, d, m]) => {
      setSummary(s.data)
      setBreakdown(b.data)
      setDaily(d.data)
      setMerchants(m.data)
    }).finally(() => setLoading(false))
  }, [month])

  if (loading) return (
    <div className="loading-center"><div className="spinner" /><span>Loading dashboard…</span></div>
  )

  const net = summary?.net || 0

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Dashboard — {monthLabel(month)}
        </h1>
      </div>

      <AlertPanel month={month} />
      <BalanceTracker month={month} />

      {/* Summary cards */}
      <div className="summary-grid">
        <div className="summary-card">
          <div className="label">Total Spent</div>
          <div className="value red">{fmtMoney(summary?.total_spent)}</div>
        </div>
        <div className="summary-card">
          <div className="label">Total Income</div>
          <div className="value green">{fmtMoney(summary?.total_income)}</div>
        </div>
        <div className="summary-card">
          <div className="label">Net</div>
          <div className={`value ${net >= 0 ? 'green' : 'red'}`}>{fmtMoney(Math.abs(net))}</div>
        </div>
        <div className="summary-card">
          <div className="label">Transactions</div>
          <div className="value">{summary?.transaction_count ?? '—'}</div>
        </div>
      </div>

      {/* Charts row */}
      <div className="charts-row">
        <div className="card">
          <div className="card-title">Spend by Category</div>
          <CategoryBarChart data={breakdown} />
        </div>
        <div className="card">
          <div className="card-title">Day-by-Day Spend</div>
          <DailySpendChart data={daily} />
        </div>
      </div>

      {/* Category breakdown table */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-title">Category Breakdown</div>
        <CategoryBreakdown data={breakdown} />
      </div>

      {/* Top merchants */}
      <div className="card">
        <div className="card-title">Top Merchants</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Merchant</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th style={{ textAlign: 'right' }}>Transactions</th>
                <th style={{ textAlign: 'right' }}>Avg per txn</th>
              </tr>
            </thead>
            <tbody>
              {merchants.map((m, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--text3)', width: 30 }}>{i + 1}</td>
                  <td style={{ fontWeight: 500 }}>{m.merchant}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtMoney(m.total)}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{m.count}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{fmtMoney(m.total / m.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
