import React, { useState, useEffect } from 'react'
import api, { fmtMoney } from '../api/client'

export default function BalanceTracker({ month }) {
  const [data, setData] = useState(null)
  const [input, setInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const load = () => {
    api.get('/balance', { params: { month } })
      .then(r => {
        setData(r.data)
        if (r.data.actual_balance != null) setInput(r.data.actual_balance.toString())
      })
      .catch(() => {})
  }

  useEffect(() => { load() }, [month])

  const handleSave = async () => {
    const val = parseFloat(input)
    if (isNaN(val)) return
    setSaving(true)
    try {
      const r = await api.post('/balance', { actual_balance: val })
      setData(prev => ({ ...prev, ...r.data, actual_balance: val }))
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  if (!data) return null

  const diff = data.actual_balance != null ? data.actual_balance - data.expected_balance : null
  const pctMonth = Math.round((data.pct_month_elapsed || 0) * 100)
  const pctBudget = Math.round((data.pct_budget_used || 0) * 100)
  const budgetColor = pctBudget > 100 ? 'var(--red)' : pctBudget > 80 ? 'var(--amber)' : 'var(--green)'

  return (
    <div className="balance-tracker">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '.75rem' }}>
        <span className="card-title" style={{ margin: 0 }}>Balance Tracker</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <label style={{ fontSize: '.875rem', fontWeight: 500, color: 'var(--text2)', whiteSpace: 'nowrap' }}>
          Today's actual balance:
        </label>
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, color: 'var(--text3)' }}>R</span>
          <input
            className="form-control"
            type="number"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="0.00"
            style={{ width: '150px' }}
          />
          <button
            className="btn btn-primary btn-sm"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? '…' : saved ? '✓ Saved' : 'Save'}
          </button>
        </div>
      </div>

      <div className="balance-grid">
        <div className="balance-stat">
          <div className="label">Actual Balance</div>
          <div className="val" style={{ color: 'var(--text)' }}>
            {data.actual_balance != null ? fmtMoney(data.actual_balance) : '—'}
          </div>
        </div>
        <div className="balance-stat">
          <div className="label">Expected Balance</div>
          <div className="val">{fmtMoney(data.expected_balance)}</div>
        </div>
        <div className="balance-stat">
          <div className="label">Difference</div>
          <div className="val" style={{ color: diff == null ? 'var(--text3)' : diff >= 0 ? 'var(--green)' : 'var(--red)' }}>
            {diff != null ? (diff >= 0 ? '+' : '') + fmtMoney(Math.abs(diff)) : '—'}
          </div>
        </div>
        <div className="balance-stat">
          <div className="label">Total Income</div>
          <div className="val" style={{ color: 'var(--green)' }}>{fmtMoney(data.total_income)}</div>
        </div>
        <div className="balance-stat">
          <div className="label">Total Expenses</div>
          <div className="val" style={{ color: 'var(--red)' }}>{fmtMoney(data.total_expenses)}</div>
        </div>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem', color: 'var(--text3)', marginBottom: '.25rem' }}>
          <span>Month progress: {pctMonth}%</span>
          <span style={{ color: budgetColor }}>Budget used: {pctBudget}%</span>
        </div>
        <div style={{ position: 'relative', height: '12px', background: 'var(--bg3)', borderRadius: '999px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${Math.min(pctMonth, 100)}%`, background: 'var(--border)', borderRadius: '999px' }} />
          <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${Math.min(pctBudget, 100)}%`, background: budgetColor, borderRadius: '999px', opacity: .8 }} />
        </div>
        <div style={{ fontSize: '.75rem', color: 'var(--text3)', marginTop: '.25rem' }}>
          Budget: {fmtMoney(data.total_budget)}
        </div>
      </div>
    </div>
  )
}
