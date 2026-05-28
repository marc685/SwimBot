import React, { useState } from 'react'
import { fmtMoney } from '../api/client'
import { CATEGORIES } from '../api/client'

export default function CategoryBreakdown({ data }) {
  const [sortCol, setSortCol] = useState('this_month')
  const [sortDir, setSortDir] = useState(-1)

  if (!data || data.length === 0) return (
    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text3)' }}>No data for this month.</div>
  )

  const sorted = [...data].sort((a, b) => (a[sortCol] - b[sortCol]) * sortDir)

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => -d)
    else { setSortCol(col); setSortDir(-1) }
  }

  const SortIcon = ({ col }) => sortCol === col ? (sortDir === -1 ? ' ↓' : ' ↑') : ''

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th style={{ cursor: 'pointer' }} onClick={() => handleSort('category')}>Category<SortIcon col="category" /></th>
            <th style={{ cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('this_month')}>This Month<SortIcon col="this_month" /></th>
            <th style={{ cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('last_month')}>Last Month<SortIcon col="last_month" /></th>
            <th style={{ cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('avg_3month')}>3-Mo Avg<SortIcon col="avg_3month" /></th>
            <th style={{ textAlign: 'right' }}>Budget</th>
            <th style={{ cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('variance')}>Variance<SortIcon col="variance" /></th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr
              key={row.category}
              className={row.over_budget ? 'row-red' : row.spike ? 'row-amber' : ''}
            >
              <td style={{ fontWeight: 500 }}>{row.category}</td>
              <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtMoney(row.this_month)}</td>
              <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{fmtMoney(row.last_month)}</td>
              <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{fmtMoney(row.avg_3month)}</td>
              <td style={{ textAlign: 'right', color: 'var(--text3)' }}>
                {row.budget_limit != null ? fmtMoney(row.budget_limit) : '—'}
              </td>
              <td style={{ textAlign: 'right', color: row.variance > 0 ? 'var(--red)' : 'var(--green)' }}>
                {row.variance > 0 ? '+' : ''}{fmtMoney(Math.abs(row.variance))}
              </td>
              <td>
                {row.over_budget && <span className="badge badge-red">Over budget</span>}
                {!row.over_budget && row.spike && <span className="badge badge-amber">Spike</span>}
                {!row.over_budget && !row.spike && row.near_budget && <span className="badge badge-amber">Near limit</span>}
                {!row.over_budget && !row.spike && !row.near_budget && row.this_month > 0 && <span className="badge badge-green">On track</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
