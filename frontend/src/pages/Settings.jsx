import React, { useState, useEffect } from 'react'
import api, { currentMonth, monthList } from '../api/client'

export default function Settings() {
  const [settings, setSettings] = useState({})
  const [form, setForm] = useState({})
  const [saved, setSaved] = useState(false)
  const [exportMonth, setExportMonth] = useState(currentMonth())
  const [exportCat, setExportCat] = useState('')
  const [categories, setCategories] = useState([])
  const months = monthList(18)

  useEffect(() => {
    Promise.all([
      api.get('/settings'),
      api.get('/categories'),
    ]).then(([s, c]) => {
      setSettings(s.data)
      setForm(s.data)
      setCategories(c.data)
    })
  }, [])

  const handleSave = async () => {
    await api.put('/settings', { settings: form })
    setSettings(form)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleExport = () => {
    const params = new URLSearchParams()
    if (exportMonth) params.set('month', exportMonth)
    if (exportCat) params.set('category', exportCat)
    window.open(`/api/export/csv?${params.toString()}`)
  }

  const Field = ({ k, label, type = 'text', placeholder }) => (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <input
        className="form-control"
        type={type}
        value={form[k] || ''}
        onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))}
        placeholder={placeholder}
        style={{ maxWidth: 320 }}
      />
    </div>
  )

  return (
    <div>
      <h1 className="page-title">Settings</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
        {/* Account settings */}
        <div className="card">
          <div className="card-title">Account</div>
          <Field k="account_name" label="Account name" placeholder="Primary Cheque Account" />
          <Field k="opening_balance" label="Opening balance (R)" type="number" placeholder="0" />
          <Field k="currency_symbol" label="Currency symbol" placeholder="R" />
          <button
            className="btn btn-primary"
            onClick={handleSave}
            style={{ marginTop: '.5rem' }}
          >
            {saved ? '✓ Saved' : 'Save Settings'}
          </button>
        </div>

        {/* Export */}
        <div className="card">
          <div className="card-title">Export Data</div>
          <div className="form-group">
            <label className="form-label">Month</label>
            <select
              className="form-control"
              value={exportMonth}
              onChange={e => setExportMonth(e.target.value)}
              style={{ maxWidth: 260 }}
            >
              <option value="">All months</option>
              {months.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Category (optional)</label>
            <select
              className="form-control"
              value={exportCat}
              onChange={e => setExportCat(e.target.value)}
              style={{ maxWidth: 260 }}
            >
              <option value="">All categories</option>
              {categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <button className="btn btn-primary" onClick={handleExport}>
            ⬇ Export CSV
          </button>
        </div>

        {/* About */}
        <div className="card">
          <div className="card-title">About</div>
          <p style={{ fontSize: '.875rem', color: 'var(--text2)', lineHeight: 1.7 }}>
            <strong>Household Expense Analyser</strong><br />
            Tracks and categorises your household spending with ML-powered auto-categorisation.<br /><br />
            Currency: South African Rand (R)<br />
            Date format: DD/MM/YYYY<br />
            Database: SQLite (local)
          </p>
        </div>
      </div>
    </div>
  )
}
