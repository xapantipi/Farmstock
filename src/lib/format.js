export const ROLE_LABEL = { worker: 'Farm Worker', foreman: 'Farm Foreman', owner: 'Farm Owner' }
export const TOOL_STATUSES = ['Available', 'In Use', 'Under Repair', 'Lost']
export const TOOL_CONDITIONS = ['Good', 'Fair', 'Poor']
export const TOOL_CATEGORIES = ['Hand Tool', 'Power Tool', 'Hauling', 'Spraying Equipment', 'Irrigation', 'Other']
export const ITEM_CATEGORIES = ['Feed', 'Seed', 'Fertilizer', 'Other Supply']

// 12.00 -> "12", 2.50 -> "2.5"
export const qty = (n) => (n === null || n === undefined ? '' : String(Number(n)))

// Today in the user's time zone, as YYYY-MM-DD
export const todayISO = () => new Date().toLocaleDateString('en-CA')

const toISO = (d) => d.toLocaleDateString('en-CA')

export function mondayOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = d.getDay() || 7 // Sunday = 7
  d.setDate(d.getDate() - day + 1)
  return d
}

// The current week and the previous `count - 1` weeks, newest first (Monday to Sunday)
export function recentWeeks(count = 26) {
  const weeks = []
  const start = mondayOf()
  for (let i = 0; i < count; i++) {
    const mon = new Date(start)
    mon.setDate(start.getDate() - 7 * i)
    const sun = new Date(mon)
    sun.setDate(mon.getDate() + 6)
    weeks.push({ start: toISO(mon), end: toISO(sun), label: weekLabel(mon, sun) })
  }
  return weeks
}

export function weekLabel(mon, sun) {
  const opts = { month: 'short', day: 'numeric' }
  return `${mon.toLocaleDateString('en-US', opts)} to ${sun.toLocaleDateString('en-US', { ...opts, year: 'numeric' })}`
}

export const longDate = (iso) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''

export const dateTime = (ts) =>
  ts ? new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

// Accepts "10", "2.5"; rejects "", "abc", "0", "-5"
export function parseQuantity(text) {
  const t = String(text ?? '').trim()
  if (t === '') return { error: 'Quantity is required.' }
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return { error: 'Quantity must be a number (e.g. 10 or 2.5).' }
  const n = Number(t)
  if (n <= 0) return { error: 'Quantity must be greater than zero.' }
  return { value: n }
}
