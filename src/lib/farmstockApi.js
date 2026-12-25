// Every call FarmStock makes to Supabase lives in this file.
// Each function returns { data, error }; error.message is a sentence the user can read.
import { supabase } from './supabaseClient'

// Database rule names -> messages shown in the app
const MESSAGES = {
  tools_name_check: 'Tool name is required.',
  tools_category_check: 'Category is required.',
  tools_holder_only_when_in_use: 'Holder is required when the status is In Use.',
  stock_transactions_quantity_check: 'Quantity must be greater than zero.',
  stock_transactions_txn_date_check: 'The date cannot be in the future.',
  stock_in_needs_supplier: 'Supplier is required for a stock-in.',
  stock_out_needs_purpose: 'Purpose is required for a stock-out.',
  stock_items_low_stock_threshold_check: 'Threshold must be a whole number of 0 or more.',
  stock_items_name_key: 'An item with this name already exists.',
  stock_items_name_check: 'Item name is required.',
  stock_items_unit_check: 'Unit is required.',
}

function friendly(result) {
  const { error } = result
  if (!error) return result
  const text = `${error.message || ''} ${error.details || ''}`
  let message = error.message
  const key = Object.keys(MESSAGES).find((k) => text.includes(k))
  if (key) message = MESSAGES[key]
  else if (error.code === '42501' && !text.includes('Only the Foreman')) message = 'You do not have permission to do this.'
  else if (/Failed to fetch|NetworkError|Load failed/i.test(text))
    message = 'Cannot reach the server. Check your internet connection and try again. Your entries are kept.'
  else if (/JWT expired|invalid JWT/i.test(text)) message = 'Your session expired. Please log in again.'
  return { ...result, data: null, error: { ...error, message } }
}

async function nameMap() {
  const { data } = await supabase.from('profiles').select('id, full_name')
  return Object.fromEntries((data || []).map((p) => [p.id, p.full_name]))
}

// ---------- Auth ----------
export async function getSession() {
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session))
  return () => data.subscription.unsubscribe()
}

export async function signIn(email, password) {
  const result = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (result.error) {
    const invalid = /invalid login credentials/i.test(result.error.message)
    return invalid ? { data: null, error: { message: 'Invalid email or password.' } } : friendly(result)
  }
  return { data: result.data, error: null }
}

export const signOut = () => supabase.auth.signOut()

export async function getMyProfile(userId) {
  const result = await supabase
    .from('profiles')
    .select('id, full_name, email, role, active')
    .eq('id', userId)
    .maybeSingle()
  if (result.error) return friendly(result)
  if (!result.data || !result.data.active) return { data: null, error: { message: 'This account is not active. Ask the farm owner.' } }
  return result
}

export async function listStaff() {
  return friendly(
    await supabase.from('profiles').select('id, full_name, role').eq('active', true).order('full_name')
  )
}

// ---------- UC_1 Register Tool / UC_2 Update Tool Status ----------
export async function listTools() {
  const [tools, names] = await Promise.all([supabase.from('tools').select('*').order('id'), nameMap()])
  if (tools.error) return friendly(tools)
  return { data: tools.data.map((t) => ({ ...t, holder_name: names[t.holder_id] || null })), error: null }
}

export async function registerTool({ name, category, condition }) {
  return friendly(
    await supabase.from('tools').insert({ name: name.trim(), category, condition }).select().single()
  )
}

export async function updateToolStatus(toolId, { status, holderId, remarks }) {
  return friendly(
    await supabase
      .from('tools')
      .update({ status, holder_id: status === 'In Use' ? holderId : null, remarks: remarks?.trim() || null })
      .eq('id', toolId)
      .select()
      .single()
  )
}

export async function getToolHistory(toolId) {
  const [history, names] = await Promise.all([
    supabase.from('tool_status_history').select('*').eq('tool_id', toolId).order('changed_at', { ascending: false }),
    nameMap(),
  ])
  if (history.error) return friendly(history)
  return {
    data: history.data.map((h) => ({
      ...h,
      holder_name: names[h.holder_id] || null,
      changed_by_name: names[h.changed_by] || 'Admin',
    })),
    error: null,
  }
}

// ---------- UC_3 to UC_6 Inventory ----------
export async function getInventory() {
  return friendly(await supabase.from('v_inventory').select('*').order('id'))
}

export async function getLowStockItems() {
  return friendly(await supabase.from('v_low_stock_items').select('*').order('id'))
}

export async function addItem({ name, category, unit }) {
  return friendly(
    await supabase.from('stock_items').insert({ name: name.trim(), category, unit: unit.trim() }).select().single()
  )
}

export async function logStockIn({ itemId, quantity, date, supplier }) {
  return friendly(
    await supabase
      .from('stock_transactions')
      .insert({ item_id: itemId, txn_type: 'IN', quantity, txn_date: date, supplier: supplier.trim() })
      .select()
      .single()
  )
}

export async function logStockOut({ itemId, quantity, date, purpose }) {
  return friendly(
    await supabase
      .from('stock_transactions')
      .insert({ item_id: itemId, txn_type: 'OUT', quantity, txn_date: date, purpose: purpose.trim() })
      .select()
      .single()
  )
}

export async function listItemTransactions(itemId, limit = 10) {
  const [txns, names] = await Promise.all([
    supabase.from('stock_transactions').select('*').eq('item_id', itemId).order('created_at', { ascending: false }).limit(limit),
    nameMap(),
  ])
  if (txns.error) return friendly(txns)
  return { data: txns.data.map((t) => ({ ...t, recorded_by_name: names[t.recorded_by] || 'Admin' })), error: null }
}

// ---------- UC_5 Low Stock Alert (Foreman / Owner) ----------
export async function setThreshold(itemId, threshold) {
  const result = friendly(
    await supabase.from('stock_items').update({ low_stock_threshold: threshold }).eq('id', itemId).select().maybeSingle()
  )
  if (!result.error && !result.data) {
    return { data: null, error: { message: 'Only the Foreman or the Owner can change thresholds.' } }
  }
  return result
}

// ---------- UC_7 View Dashboard (Foreman / Owner) ----------
export async function getDashboard() {
  const [tools, categories, lowStock, recent, toolChanges, names] = await Promise.all([
    supabase.from('v_dashboard_tool_status').select('*'),
    supabase.from('v_dashboard_stock_by_category').select('*'),
    supabase.from('v_low_stock_items').select('*').order('id'),
    supabase.from('v_recent_transactions').select('*').limit(8),
    supabase.from('tool_status_history').select('*').order('changed_at', { ascending: false }).limit(6),
    nameMap(),
  ])
  const failed = [tools, categories, lowStock, recent, toolChanges].find((r) => r.error)
  if (failed) return friendly(failed)
  if (tools.data.length === 0) return { data: null, error: { message: 'Access denied', code: 'denied' } }
  return {
    data: {
      toolStatus: tools.data,
      stockByCategory: categories.data,
      lowStock: lowStock.data,
      recent: recent.data,
      toolChanges: toolChanges.data.map((h) => ({ ...h, changed_by_name: names[h.changed_by] || 'Admin' })),
    },
    error: null,
  }
}

// ---------- UC_8 Weekly Report (Foreman / Owner) ----------
// weekStart: a Monday, 'YYYY-MM-DD'
export async function getWeeklyReport(weekStart) {
  const [report, tools] = await Promise.all([
    supabase.rpc('weekly_report', { p_week_start: weekStart }),
    supabase.from('v_dashboard_tool_status').select('*'),
  ])
  if (report.error) return friendly(report)
  if (tools.error) return friendly(tools)
  return { data: { items: report.data, toolStatus: tools.data }, error: null }
}
