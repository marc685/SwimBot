import React, { useState, useEffect } from 'react'
import api, { fmtMoney, CATEGORIES } from '../api/client'

export default function Categories({ month }) {
  const [categories, setCategories] = useState([])
  const [budgets, setBudgets] = useState([])
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)

  // Modals state
  const [renamingCat, setRenamingCat] = useState(null)
  const [newName, setNewName] = useState('')
  const [mergeSrc, setMergeSrc] = useState([])
  const [mergeDst, setMergeDst] = useState('')
  const [showMerge, setShowMerge] = useState(false)
  const [newRulePattern, setNewRulePattern] = useState('')
  const [newRuleCat, setNewRuleCat] = useState(CATEGORIES[0])
  const [editBudgetCat, setEditBudgetCat] = useState(null)
  const [editBudgetVal, setEditBudgetVal] = useState('')
  const [newCatName, setNewCatName] = useState('')
  const [tab, setTab] = useState('categories')

  const load = () => {
    setLoading(true)
    Promise.all([
      api.get('/categories'),
      api.get('/budgets'),
      api.get('/rules'),
    ]).then(([c, b, r]) => {
      setCategories(c.data)
      setBudgets(b.data)
      setRules(r.data)
    }).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const budgetMap = Object.fromEntries(budgets.map(b => [b.category, b]))

  const handleRename = async () => {
    if (!newName.trim()) return
    await api.put(`/categories/${encodeURIComponent(renamingCat)}/rename`, { new_name: newName.trim() })
    setRenamingCat(null)
    setNewName('')
    load()
  }

  const handleMerge = async () => {
    if (!mergeDst || mergeSrc.length === 0) return
    await api.post('/categories/merge', { source_categories: mergeSrc, target_category: mergeDst })
    setMergeSrc([])
    setMergeDst('')
    setShowMerge(false)
    load()
  }

  const handleBudgetSave = async () => {
    const val = parseFloat(editBudgetVal)
    if (isNaN(val)) return
    await api.post('/budgets', { category: editBudgetCat, monthly_limit: val })
    setEditBudgetCat(null)
    setEditBudgetVal('')
    load()
  }

  const handleAddRule = async () => {
    if (!newRulePattern.trim()) return
    await api.post('/rules', { keyword_pattern: newRulePattern.trim(), category: newRuleCat })
    setNewRulePattern('')
    load()
  }

  const handleDeleteRule = async (id) => {
    await api.delete(`/rules/${id}`)
    load()
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <h1 className="page-title">Category Management</h1>

      <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1.5rem' }}>
        {['categories', 'budgets', 'rules'].map(t => (
          <button
            key={t}
            className={`btn ${tab === t ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(t)}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
        <button className="btn btn-secondary" onClick={() => setShowMerge(true)} style={{ marginLeft: 'auto' }}>
          Merge Categories
        </button>
      </div>

      {/* Categories tab */}
      {tab === 'categories' && (
        <div className="card">
          <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1rem', alignItems: 'center' }}>
            <input
              className="form-control"
              placeholder="New category name…"
              value={newCatName}
              onChange={e => setNewCatName(e.target.value)}
              style={{ maxWidth: 220 }}
            />
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                if (!newCatName.trim()) return
                await api.post('/rules', { keyword_pattern: '_new_cat_placeholder_', category: newCatName.trim() })
                setNewCatName('')
                load()
              }}
            >Add</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Transactions</th>
                  <th style={{ textAlign: 'right' }}>Budget Limit</th>
                  <th style={{ textAlign: 'right' }}>Rules</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map(cat => (
                  <tr key={cat.name}>
                    <td style={{ fontWeight: 500 }}>
                      {renamingCat === cat.name ? (
                        <div style={{ display: 'flex', gap: '.5rem' }}>
                          <input
                            className="form-control"
                            value={newName}
                            onChange={e => setNewName(e.target.value)}
                            style={{ width: 150 }}
                          />
                          <button className="btn btn-primary btn-sm" onClick={handleRename}>Save</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setRenamingCat(null)}>Cancel</button>
                        </div>
                      ) : cat.name}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{cat.transaction_count}</td>
                    <td style={{ textAlign: 'right' }}>
                      {editBudgetCat === cat.name ? (
                        <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end' }}>
                          <input
                            className="form-control"
                            type="number"
                            value={editBudgetVal}
                            onChange={e => setEditBudgetVal(e.target.value)}
                            style={{ width: 100 }}
                          />
                          <button className="btn btn-primary btn-sm" onClick={handleBudgetSave}>Save</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setEditBudgetCat(null)}>✕</button>
                        </div>
                      ) : (
                        <span
                          style={{ cursor: 'pointer', color: budgetMap[cat.name] ? 'var(--text)' : 'var(--text3)' }}
                          onClick={() => {
                            setEditBudgetCat(cat.name)
                            setEditBudgetVal(budgetMap[cat.name]?.monthly_limit?.toString() || '')
                          }}
                        >
                          {budgetMap[cat.name] ? fmtMoney(budgetMap[cat.name].monthly_limit) : '+ Set budget'}
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{cat.keyword_rules.length}</td>
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => { setRenamingCat(cat.name); setNewName(cat.name) }}
                      >✏️ Rename</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Budgets tab */}
      {tab === 'budgets' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Monthly Budget</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map(cat => (
                  <tr key={cat.name}>
                    <td style={{ fontWeight: 500 }}>{cat.name}</td>
                    <td style={{ textAlign: 'right' }}>
                      {editBudgetCat === cat.name ? (
                        <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end' }}>
                          <input
                            className="form-control"
                            type="number"
                            value={editBudgetVal}
                            onChange={e => setEditBudgetVal(e.target.value)}
                            style={{ width: 120 }}
                          />
                          <button className="btn btn-primary btn-sm" onClick={handleBudgetSave}>Save</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setEditBudgetCat(null)}>✕</button>
                        </div>
                      ) : (
                        budgetMap[cat.name] ? fmtMoney(budgetMap[cat.name].monthly_limit) : <span style={{ color: 'var(--text3)' }}>Not set</span>
                      )}
                    </td>
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setEditBudgetCat(cat.name)
                          setEditBudgetVal(budgetMap[cat.name]?.monthly_limit?.toString() || '')
                        }}
                      >✏️ Edit</button>
                      {budgetMap[cat.name] && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            await api.delete(`/budgets/${budgetMap[cat.name].id}`)
                            load()
                          }}
                        >🗑️</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rules tab */}
      {tab === 'rules' && (
        <div className="card">
          <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="form-control"
              placeholder="Keyword pattern (e.g. woolworths)"
              value={newRulePattern}
              onChange={e => setNewRulePattern(e.target.value)}
              style={{ maxWidth: 220 }}
            />
            <select
              className="form-control"
              value={newRuleCat}
              onChange={e => setNewRuleCat(e.target.value)}
              style={{ maxWidth: 200 }}
            >
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button className="btn btn-primary btn-sm" onClick={handleAddRule}>Add Rule</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Keyword Pattern</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Match Count</th>
                  <th>Last Used</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map(rule => (
                  <tr key={rule.id}>
                    <td><code style={{ fontSize: '.8rem', background: 'var(--bg3)', padding: '.1rem .4rem', borderRadius: 4 }}>{rule.keyword_pattern}</code></td>
                    <td>
                      <span className="badge badge-blue">{rule.category}</span>
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--text2)' }}>{rule.match_count}</td>
                    <td style={{ color: 'var(--text3)', fontSize: '.8rem' }}>
                      {rule.last_used ? new Date(rule.last_used).toLocaleDateString('en-ZA') : '—'}
                    </td>
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDeleteRule(rule.id)}
                      >🗑️</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Merge modal */}
      {showMerge && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200,
        }}>
          <div className="card" style={{ width: 460, maxHeight: '80vh', overflow: 'auto' }}>
            <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Merge Categories</h2>
            <div className="form-group">
              <label className="form-label">Source categories (will be merged INTO target)</label>
              {categories.map(cat => (
                <label key={cat.name} style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.3rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={mergeSrc.includes(cat.name)}
                    onChange={e => {
                      if (e.target.checked) setMergeSrc(s => [...s, cat.name])
                      else setMergeSrc(s => s.filter(x => x !== cat.name))
                    }}
                  />
                  {cat.name} ({cat.transaction_count} transactions)
                </label>
              ))}
            </div>
            <div className="form-group">
              <label className="form-label">Target category</label>
              <select className="form-control" value={mergeDst} onChange={e => setMergeDst(e.target.value)}>
                <option value="">Select target…</option>
                {categories.map(cat => <option key={cat.name} value={cat.name}>{cat.name}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button className="btn btn-secondary" onClick={() => setShowMerge(false)}>Cancel</button>
              <button className="btn btn-danger" onClick={handleMerge}>Merge</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
