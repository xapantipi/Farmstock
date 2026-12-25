import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../lib/farmstockApi'
import { ITEM_CATEGORIES, dateTime, longDate, parseQuantity, qty, todayISO } from '../lib/format'
import {
  Button, Card, ErrorBox, Field, FormError, Loading, Modal, PageHeader, StockBadge, inputClass, useToast,
} from '../components/ui'

const stockChanged = () => window.dispatchEvent(new Event('farmstock:stock-changed'))

export default function Inventory() {
  const { canLog, canManage } = useAuth()
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState(null) // { type: 'IN' | 'OUT' | 'add' | 'threshold' | 'history', item? }
  const filter = params.get('filter') === 'low' ? 'Low stock' : params.get('category') || 'All'

  const load = useCallback(async () => {
    const { data, error } = await api.getInventory()
    if (error) setError(error.message)
    else {
      setItems(data)
      setError(null)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const low = useMemo(() => (items || []).filter((i) => i.stock_status === 'LOW STOCK'), [items])
  const shown = useMemo(() => {
    if (filter === 'All') return items || []
    if (filter === 'Low stock') return low
    return (items || []).filter((i) => i.category === filter)
  }, [items, low, filter])

  const setFilter = (f) => setParams(f === 'All' ? {} : f === 'Low stock' ? { filter: 'low' } : { category: f })
  const close = () => setModal(null)
  const saved = async () => {
    setModal(null)
    await load()
    stockChanged()
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Feeds, seeds, fertilizers and other supplies in one view."
        actions={
          canLog && (
            <>
              <Button onClick={() => setModal({ type: 'IN' })}>Stock In</Button>
              <Button onClick={() => setModal({ type: 'OUT' })}>Stock Out</Button>
              <Button variant="secondary" onClick={() => setModal({ type: 'add' })}>+ Add New Item</Button>
            </>
          )
        }
      />

      {/* UC_5 low-stock alert panel */}
      {items && (
        low.length > 0 ? (
          <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="alert">
            <h2 className="mb-2 font-semibold text-amber-900">⚠ Low stock: {low.length} item{low.length > 1 ? 's' : ''} below threshold</h2>
            <ul className="grid gap-1 text-sm text-amber-900 sm:grid-cols-2">
              {low.map((i) => (
                <li key={i.id}>
                  <b>{i.name}</b>: {qty(i.current_qty)} {i.unit} left (threshold {i.low_stock_threshold})
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
            All items are at or above their threshold.
          </div>
        )
      )}

      <div className="mb-4 flex flex-wrap gap-1">
        {['All', ...ITEM_CATEGORIES, 'Low stock'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              filter === f ? 'bg-green-800 text-white' : 'bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!items && !error && <Loading />}
      {items && (
        <ul className="space-y-3 sm:hidden">
          {shown.map((i) => (
            <li key={i.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{i.name}</div>
                  <div className="text-xs text-stone-500">{i.id} · {i.category} · threshold {i.low_stock_threshold}</div>
                </div>
                <StockBadge status={i.stock_status} />
              </div>
              <div className="my-2 text-2xl font-bold tabular-nums">
                {qty(i.current_qty)} <span className="text-base font-normal text-stone-500">{i.unit}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {canLog && <Button className="flex-1" onClick={() => setModal({ type: 'IN', item: i })}>In</Button>}
                {canLog && <Button className="flex-1" onClick={() => setModal({ type: 'OUT', item: i })}>Out</Button>}
                {canManage && <Button variant="secondary" onClick={() => setModal({ type: 'threshold', item: i })}>Set Threshold</Button>}
                <Button variant="secondary" onClick={() => setModal({ type: 'history', item: i })}>History</Button>
              </div>
            </li>
          ))}
          {shown.length === 0 && <li className="py-8 text-center text-stone-500">No items in this category.</li>}
        </ul>
      )}
      {items && (
        <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm sm:block">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Item ID</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">On hand</th>
                <th className="px-4 py-3 text-right">Threshold</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} className="border-t border-stone-100">
                  <td className="px-4 py-3 font-mono text-xs">{i.id}</td>
                  <td className="px-4 py-3 font-medium">{i.name}</td>
                  <td className="px-4 py-3">{i.category}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <b>{qty(i.current_qty)}</b> <span className="text-stone-500">{i.unit}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{i.low_stock_threshold}</td>
                  <td className="px-4 py-3"><StockBadge status={i.stock_status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {canLog && <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ type: 'IN', item: i })}>In</Button>}
                      {canLog && <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ type: 'OUT', item: i })}>Out</Button>}
                      {canManage && <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ type: 'threshold', item: i })}>Set Threshold</Button>}
                      <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ type: 'history', item: i })}>History</Button>
                    </div>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No items in this category.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {(modal?.type === 'IN' || modal?.type === 'OUT') && (
        <StockModal type={modal.type} items={items || []} preselect={modal.item} onClose={close} onSaved={saved} />
      )}
      {modal?.type === 'add' && <AddItemModal onClose={close} onSaved={saved} />}
      {modal?.type === 'threshold' && <ThresholdModal item={modal.item} onClose={close} onSaved={saved} />}
      {modal?.type === 'history' && <ItemHistoryModal item={modal.item} onClose={close} />}
    </>
  )
}

// ---------- UC_3 Log Stock In, UC_4 Log Stock Out, UC_6 Manage Supply Stock ----------
function StockModal({ type, items, preselect, onClose, onSaved }) {
  const toast = useToast()
  const isIn = type === 'IN'
  const [itemId, setItemId] = useState(preselect?.id || '')
  const [quantity, setQuantity] = useState('')
  const [date, setDate] = useState(todayISO())
  const [party, setParty] = useState('') // supplier (IN) or purpose (OUT)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)
  const item = items.find((i) => i.id === itemId)

  async function save(e) {
    e.preventDefault()
    setFormError(null)
    const errs = {}
    if (!itemId) errs.item = 'Select an item.'
    const q = parseQuantity(quantity)
    if (q.error) errs.quantity = q.error
    if (!date) errs.date = 'Date is required.'
    else if (date > todayISO()) errs.date = 'The date cannot be in the future.'
    if (!party.trim()) errs.party = isIn ? 'Supplier is required.' : 'Purpose is required.'
    if (!isIn && item && !q.error && q.value > Number(item.current_qty)) {
      errs.quantity = `Not enough stock. Only ${qty(item.current_qty)} ${item.unit} available.`
    }
    setErrors(errs)
    if (Object.keys(errs).length) return

    setBusy(true)
    const payload = { itemId, quantity: q.value, date }
    const { error } = isIn
      ? await api.logStockIn({ ...payload, supplier: party })
      : await api.logStockOut({ ...payload, purpose: party })
    setBusy(false)
    if (error) {
      setFormError(error.message)
      return
    }
    const newQty = Number(item.current_qty) + (isIn ? q.value : -q.value)
    const nowLow = newQty < item.low_stock_threshold
    const wasLow = item.stock_status === 'LOW STOCK'
    let note = ''
    if (nowLow && !wasLow) note = ' Low-stock alert raised.'
    if (!nowLow && wasLow) note = ' Low-stock alert cleared.'
    toast(`Saved. ${item.name} is now ${qty(newQty)} ${item.unit}.${note}`)
    onSaved()
  }

  return (
    <Modal title={isIn ? 'Stock In (delivery received)' : 'Stock Out (used or dispensed)'} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <FormError message={formError} />
        <Field label="Item" error={errors.item} hint={item ? `On hand: ${qty(item.current_qty)} ${item.unit}` : undefined}>
          <select className={inputClass(errors.item)} value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Select an item</option>
            {['Feed', 'Seed', 'Fertilizer', 'Other Supply'].map((cat) => (
              <optgroup key={cat} label={cat}>
                {items.filter((i) => i.category === cat).map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({qty(i.current_qty)} {i.unit})</option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label={`Quantity${item ? ` (${item.unit})` : ''}`} error={errors.quantity}>
          <input className={inputClass(errors.quantity)} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="e.g. 10" />
        </Field>
        <Field label={isIn ? 'Delivery date' : 'Date used'} error={errors.date}>
          <input type="date" className={inputClass(errors.date)} value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={isIn ? 'Supplier' : 'Purpose'} error={errors.party}>
          <input
            className={inputClass(errors.party)}
            value={party}
            onChange={(e) => setParty(e.target.value)}
            placeholder={isIn ? 'e.g. Santos Agrivet Supply' : 'e.g. Planting, Field 3'}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function AddItemModal({ onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', category: '', unit: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setFormError(null)
    const errs = {}
    if (!form.name.trim()) errs.name = 'Item name is required.'
    if (!form.category) errs.category = 'Select a category.'
    if (!form.unit.trim()) errs.unit = 'Unit is required.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    const { data, error } = await api.addItem(form)
    setBusy(false)
    if (error) {
      setFormError(error.message)
      return
    }
    toast(`Added ${data.id} ${data.name}. Log a Stock In to record its quantity.`)
    onSaved()
  }

  return (
    <Modal title="Add New Item" onClose={onClose}>
      <form onSubmit={save} noValidate>
        <FormError message={formError} />
        <Field label="Item name" error={errors.name}>
          <input className={inputClass(errors.name)} value={form.name} onChange={set('name')} placeholder="e.g. Livestock Vitamins" />
        </Field>
        <Field label="Category" error={errors.category}>
          <select className={inputClass(errors.category)} value={form.category} onChange={set('category')}>
            <option value="">Select a category</option>
            {ITEM_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Unit" error={errors.unit} hint="e.g. sack (50 kg), kg, pack, roll, bottle">
          <input className={inputClass(errors.unit)} value={form.unit} onChange={set('unit')} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add Item'}</Button>
        </div>
      </form>
    </Modal>
  )
}

// ---------- UC_5 Low Stock Alert: set threshold (Foreman / Owner) ----------
function ThresholdModal({ item, onClose, onSaved }) {
  const toast = useToast()
  const [value, setValue] = useState(String(item.low_stock_threshold))
  const [error, setError] = useState(null)
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    setFormError(null)
    const t = value.trim()
    if (!/^\d+$/.test(t)) {
      setError('Threshold must be a whole number of 0 or more.')
      return
    }
    setError(null)
    setBusy(true)
    const { error } = await api.setThreshold(item.id, Number(t))
    setBusy(false)
    if (error) {
      setFormError(error.message)
      return
    }
    const low = Number(item.current_qty) < Number(t)
    toast(`Threshold for ${item.name} set to ${t}. ${low ? 'It is now LOW STOCK.' : 'Stock is OK.'}`)
    onSaved()
  }

  return (
    <Modal title={`Set Threshold · ${item.name}`} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <FormError message={formError} />
        <p className="mb-3 text-sm text-stone-700">
          On hand: <b>{qty(item.current_qty)} {item.unit}</b> · Current threshold: <b>{item.low_stock_threshold}</b>
        </p>
        <Field label="New threshold" error={error} hint="An alert shows when the quantity falls below this number.">
          <input className={inputClass(error)} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function ItemHistoryModal({ item, onClose }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    api.listItemTransactions(item.id).then(({ data, error }) => (error ? setError(error.message) : setRows(data)))
  }, [item.id])
  return (
    <Modal title={`${item.id} · ${item.name}`} onClose={onClose} wide>
      <p className="mb-3 text-sm text-stone-600">
        On hand: <b>{qty(item.current_qty)} {item.unit}</b> · Threshold {item.low_stock_threshold} · Latest 10 transactions
      </p>
      {error && <ErrorBox message={error} />}
      {!rows && !error && <Loading />}
      {rows && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase text-stone-500">
              <tr>
                <th className="px-3 py-2">Txn</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2">Supplier / Purpose</th>
                <th className="px-3 py-2">By</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-t border-stone-100">
                  <td className="px-3 py-2 font-mono text-xs">{t.id}</td>
                  <td className="px-3 py-2">{longDate(t.txn_date)}</td>
                  <td className={`px-3 py-2 font-semibold ${t.txn_type === 'IN' ? 'text-green-800' : 'text-red-700'}`}>{t.txn_type}</td>
                  <td className="px-3 py-2 text-right">{qty(t.quantity)}</td>
                  <td className="px-3 py-2">{t.supplier || t.purpose}</td>
                  <td className="px-3 py-2" title={dateTime(t.created_at)}>{t.recorded_by_name}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-stone-500">No transactions yet.</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </Modal>
  )
}
