import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Format a date as DD/MM/YYYY for display
export function fmtDate(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

// Format currency as R 1,234.56
export function fmtMoney(amount) {
  if (amount == null) return '—'
  return `R ${Math.abs(amount).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function fmtMoneyShort(amount) {
  if (amount == null) return '—'
  if (Math.abs(amount) >= 1000) {
    return `R ${(Math.abs(amount) / 1000).toFixed(1)}k`
  }
  return `R ${Math.abs(amount).toFixed(0)}`
}

// Current month YYYY-MM
export function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

// Generate list of months going back N months
export function monthList(n = 18) {
  const months = []
  const now = new Date()
  for (let i = 0; i < n; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = d.toLocaleDateString('en-ZA', { year: 'numeric', month: 'long' })
    months.push({ key, label })
  }
  return months
}

export function monthLabel(ym) {
  if (!ym) return ''
  const [y, m] = ym.split('-')
  const d = new Date(parseInt(y), parseInt(m) - 1, 1)
  return d.toLocaleDateString('en-ZA', { year: 'numeric', month: 'long' })
}

export const CATEGORIES = [
  'Groceries',
  'Dining & Takeaways',
  'Transport & Fuel',
  'Insurance',
  'Medical & Health',
  'Utilities & Subscriptions',
  'Entertainment',
  'Education',
  'Clothing & Personal Care',
  'Home & Garden',
  'Banking & Fees',
  'Transfers & Savings',
  'Income',
  'Other',
  'Uncategorised',
]

export const CATEGORY_COLORS = {
  'Groceries': '#4caf50',
  'Dining & Takeaways': '#ff9800',
  'Transport & Fuel': '#2196f3',
  'Insurance': '#9c27b0',
  'Medical & Health': '#f44336',
  'Utilities & Subscriptions': '#00bcd4',
  'Entertainment': '#e91e63',
  'Education': '#3f51b5',
  'Clothing & Personal Care': '#ff5722',
  'Home & Garden': '#8bc34a',
  'Banking & Fees': '#607d8b',
  'Transfers & Savings': '#009688',
  'Income': '#4caf50',
  'Other': '#9e9e9e',
  'Uncategorised': '#bdbdbd',
}

export default api
