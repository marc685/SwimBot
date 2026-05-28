import React, { useState, useEffect } from 'react'
import api from '../api/client'

export default function AlertPanel({ month }) {
  const [alerts, setAlerts] = useState([])
  const [dismissed, setDismissed] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dismissed_alerts') || '[]') } catch { return [] }
  })
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    if (!month) return
    api.get('/dashboard/alerts', { params: { month } })
      .then(r => setAlerts(r.data))
      .catch(() => {})
  }, [month])

  const saveDismissed = (ids) => {
    setDismissed(ids)
    localStorage.setItem('dismissed_alerts', JSON.stringify(ids))
  }

  const dismiss = (id) => saveDismissed([...dismissed, id])
  const dismissAll = () => saveDismissed(alerts.map(a => a.id))

  const visible = alerts.filter(a => !dismissed.includes(a.id))
  if (visible.length === 0) return null

  const icons = { budget_breach: '🔴', category_spike: '⚠️', unusual_transaction: '⚠️', uncategorised: '📋' }

  return (
    <div className="alerts-panel">
      <div className="alerts-header">
        <span style={{ fontWeight: 600, fontSize: '.9rem' }}>
          🔔 {visible.length} Alert{visible.length > 1 ? 's' : ''}
        </span>
        <div style={{ display: 'flex', gap: '.5rem' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setCollapsed(c => !c)}>
            {collapsed ? 'Show' : 'Hide'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={dismissAll}>Dismiss all</button>
        </div>
      </div>
      {!collapsed && visible.map(alert => (
        <div key={alert.id} className={`alert-item ${alert.severity}`}>
          <span className="alert-icon">{icons[alert.type] || '⚠️'}</span>
          <div className="alert-body">
            <div className="alert-title">{alert.title}</div>
            <div className="alert-msg">{alert.message}</div>
          </div>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => dismiss(alert.id)} title="Dismiss">✕</button>
        </div>
      ))}
    </div>
  )
}
