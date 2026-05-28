import React, { useState, useRef } from 'react'
import api, { fmtMoney, fmtDate, CATEGORIES } from '../api/client'

export default function Upload() {
  const [stage, setStage] = useState('drop') // drop | preview | result | review
  const [preview, setPreview] = useState(null)
  const [file, setFile] = useState(null)
  const [mapping, setMapping] = useState({ date: '', description: '', amount: '', debit: '', credit: '' })
  const [result, setResult] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [loading, setLoading] = useState(false)
  const [reviewItems, setReviewItems] = useState([])
  const fileInput = useRef()

  const handleDrop = async (e) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer?.files[0] || e.target.files?.[0]
    if (!f) return
    await handleFile(f)
  }

  const handleFile = async (f) => {
    setFile(f)
    setLoading(true)
    const formData = new FormData()
    formData.append('file', f)
    try {
      const r = await api.post('/upload/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setPreview(r.data)
      const det = r.data.detected_mapping || {}
      setMapping({
        date: det.date || '',
        description: det.description || '',
        amount: det.amount || '',
        debit: det.debit || '',
        credit: det.credit || '',
      })
      setStage('preview')
    } catch (e) {
      alert('Failed to parse file: ' + (e.response?.data?.detail || e.message))
    } finally {
      setLoading(false)
    }
  }

  const handleImport = async () => {
    if (!file) return
    setLoading(true)
    const formData = new FormData()
    formData.append('file', file)
    formData.append('date_col', mapping.date)
    formData.append('desc_col', mapping.description)
    if (mapping.amount) formData.append('amount_col', mapping.amount)
    if (mapping.debit) formData.append('debit_col', mapping.debit)
    if (mapping.credit) formData.append('credit_col', mapping.credit)
    try {
      const r = await api.post('/upload/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setResult(r.data)
      if (r.data.needs_review?.length > 0) {
        setReviewItems(r.data.needs_review.map(item => ({ ...item, newCat: item.category })))
        setStage('review')
      } else {
        setStage('result')
      }
    } catch (e) {
      alert('Import failed: ' + (e.response?.data?.detail || e.message))
    } finally {
      setLoading(false)
    }
  }

  const handleBulkCategorise = async () => {
    const items = reviewItems.map(i => ({ id: i.id, category: i.newCat }))
    await api.post('/expenses/bulk-categorise', { items })
    setStage('result')
  }

  const ColSelect = ({ label, field }) => (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <select
        className="form-control"
        value={mapping[field]}
        onChange={e => setMapping(m => ({ ...m, [field]: e.target.value }))}
      >
        <option value="">— Not mapped —</option>
        {(preview?.columns || []).map(col => (
          <option key={col} value={col}>{col}</option>
        ))}
      </select>
    </div>
  )

  return (
    <div>
      <h1 className="page-title">Upload Bank Statement</h1>

      {stage === 'drop' && (
        <div>
          <div
            className={`dropzone ${dragOver ? 'drag-over' : ''}`}
            onDrop={handleDrop}
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileInput.current?.click()}
          >
            <div className="dropzone-icon">📄</div>
            <div className="dropzone-text">Drop your bank statement here, or click to browse</div>
            <div className="dropzone-hint">Supports CSV and Excel (.xlsx) files</div>
            {loading && <div className="spinner" style={{ marginTop: '1rem' }} />}
          </div>
          <input ref={fileInput} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
        </div>
      )}

      {stage === 'preview' && preview && (
        <div>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="card-title">Column Mapping</div>
            <p style={{ fontSize: '.875rem', color: 'var(--text2)', marginBottom: '1rem' }}>
              File: <strong>{file?.name}</strong> — {preview.total_rows} rows detected. Map columns below:
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
              <ColSelect label="Date column *" field="date" />
              <ColSelect label="Description column *" field="description" />
              <ColSelect label="Amount column" field="amount" />
              <ColSelect label="Debit column" field="debit" />
              <ColSelect label="Credit column" field="credit" />
            </div>
            <p style={{ fontSize: '.8rem', color: 'var(--text3)', marginTop: '.5rem' }}>
              * Required. Use either Amount OR Debit+Credit columns.
            </p>
          </div>

          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="card-title">Preview (first 5 rows)</div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>{(preview.columns || []).map(c => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {(preview.preview || []).map((row, i) => (
                    <tr key={i}>
                      {(preview.columns || []).map(c => <td key={c}>{String(row[c] ?? '')}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '.75rem' }}>
            <button className="btn btn-secondary" onClick={() => { setStage('drop'); setFile(null); setPreview(null) }}>
              ← Back
            </button>
            <button
              className="btn btn-primary"
              onClick={handleImport}
              disabled={loading || !mapping.date || !mapping.description}
            >
              {loading ? 'Importing…' : 'Import Transactions'}
            </button>
          </div>
        </div>
      )}

      {stage === 'review' && (
        <div>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="card-title">Review Uncategorised Transactions ({reviewItems.length})</div>
            <p style={{ fontSize: '.875rem', color: 'var(--text2)', marginBottom: '1rem' }}>
              These transactions need your review. Assign categories then save.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    <th>Category</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewItems.map((item, i) => (
                    <tr key={item.id}>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text2)', fontSize: '.85rem' }}>{fmtDate(item.date)}</td>
                      <td style={{ maxWidth: 300 }}>{item.description}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        <span style={{ color: item.is_income ? 'var(--green)' : 'var(--text)' }}>
                          {item.is_income ? '+' : ''}{fmtMoney(item.amount)}
                        </span>
                      </td>
                      <td>
                        <select
                          className="form-control"
                          value={item.newCat}
                          onChange={e => {
                            const updated = [...reviewItems]
                            updated[i] = { ...item, newCat: e.target.value }
                            setReviewItems(updated)
                          }}
                          style={{ fontSize: '.85rem' }}
                        >
                          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.75rem' }}>
            <button className="btn btn-secondary" onClick={() => setStage('result')}>Skip review</button>
            <button className="btn btn-primary" onClick={handleBulkCategorise}>Save categories</button>
          </div>
        </div>
      )}

      {stage === 'result' && result && (
        <div>
          <div className="card" style={{ borderLeft: '4px solid var(--green)', marginBottom: '1.5rem' }}>
            <h3 style={{ marginBottom: '.5rem', color: 'var(--green)' }}>✅ Import Complete</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <div style={{ fontSize: '.75rem', color: 'var(--text3)', textTransform: 'uppercase', marginBottom: '.25rem' }}>Imported</div>
                <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--green)' }}>{result.imported}</div>
              </div>
              <div>
                <div style={{ fontSize: '.75rem', color: 'var(--text3)', textTransform: 'uppercase', marginBottom: '.25rem' }}>Duplicates Skipped</div>
                <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text2)' }}>{result.skipped}</div>
              </div>
              <div>
                <div style={{ fontSize: '.75rem', color: 'var(--text3)', textTransform: 'uppercase', marginBottom: '.25rem' }}>Needed Review</div>
                <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--amber)' }}>{result.needs_review_count}</div>
              </div>
            </div>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => { setStage('drop'); setFile(null); setPreview(null); setResult(null) }}
          >
            Upload another file
          </button>
        </div>
      )}
    </div>
  )
}
