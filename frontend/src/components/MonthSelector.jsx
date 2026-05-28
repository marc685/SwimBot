import React from 'react'
import { monthList } from '../api/client'

export default function MonthSelector({ value, onChange }) {
  const months = monthList(24)
  return (
    <div className="month-selector">
      <label style={{ fontSize: '.8rem', color: 'var(--text3)', marginRight: '.25rem' }}>Month</label>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {months.map(m => (
          <option key={m.key} value={m.key}>{m.label}</option>
        ))}
      </select>
    </div>
  )
}
