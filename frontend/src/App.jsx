import React, { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Trends from './pages/Trends'
import Categories from './pages/Categories'
import Upload from './pages/Upload'
import Settings from './pages/Settings'
import { currentMonth, monthList, monthLabel } from './api/client'

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light')
  const [month, setMonth] = useState(currentMonth)
  const months = monthList(18)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  return (
    <BrowserRouter>
      <div className="app-shell">
        <nav className="topnav">
          <div className="topnav-brand">💰 Expenses</div>
          <div className="topnav-links">
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/trends">Trends</NavLink>
            <NavLink to="/categories">Categories</NavLink>
            <NavLink to="/upload">Upload</NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </div>
          <div className="topnav-right">
            <div className="month-selector">
              <select
                value={month}
                onChange={e => setMonth(e.target.value)}
              >
                {months.map(m => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </div>
            <button
              className="theme-toggle"
              onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
              title="Toggle theme"
            >
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </nav>
        <main className="page-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard month={month} />} />
            <Route path="/trends" element={<Trends />} />
            <Route path="/categories" element={<Categories month={month} />} />
            <Route path="/upload" element={<Upload />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
