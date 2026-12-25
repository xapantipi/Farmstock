import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../lib/farmstockApi'
import { TOOL_CATEGORIES, TOOL_CONDITIONS, TOOL_STATUSES, dateTime, longDate } from '../lib/format'
import {
  Button, ErrorBox, Field, FormError, Loading, Modal, PageHeader, ToolStatusBadge, inputClass, useToast,
} from '../components/ui'

export default function Tools() {
  const { canLog } = useAuth()
  const [params, setParams] = useSearchParams()
  const [tools, setTools] = useState(null)
  const [staff, setStaff] = useState([])
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [highlight, setHighlight] = useState(null)
  const statusFilter = params.get('status') || 'All'

  const load = useCallback(async () => {
    const [t, s] = await Promise.all([api.listTools(), api.listStaff()])
    if (t.error) setError(t.error.message)
    else {
      setTools(t.data)
      setError(null)
    }
    setStaff(s.data || [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (tools || []).filter(
      (t) =>
        (statusFilter === 'All' || t.status === statusFilter) &&
        (!q || t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
    )
  }, [tools, search, statusFilter])

  const counts = useMemo(() => {
    const c = { All: tools?.length || 0 }
    TOOL_STATUSES.forEach((s) => (c[s] = (tools || []).filter((t) => t.status === s).length))
    return c
  }, [tools])

  const selected = tools?.find((t) => t.id === selectedId)

  return (
    <>
      <PageHeader
        title="Tools"
        subtitle="Every tool and piece of equipment, where it is and who has it."
        actions={canLog && <Button onClick={() => setAdding(true)}>+ Add Tool</Button>}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          placeholder="Search by name, Tool ID or category"
          className={`${inputClass()} sm:max-w-xs`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search tools"
        />
        <div className="flex flex-wrap gap-1">
          {['All', ...TOOL_STATUSES].map((s) => (
            <button
              key={s}
              onClick={() => setParams(s === 'All' ? {} : { status: s })}
              className={`rounded-full px-3 py-1 text-sm font-medium ${
                statusFilter === s ? 'bg-green-800 text-white' : 'bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100'
              }`}
            >
              {s} ({counts[s] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!tools && !error && <Loading />}
      {tools && (
        <ul className="space-y-3 sm:hidden">
          {shown.map((t) => (
            <li key={t.id} className={`rounded-xl border border-stone-200 p-4 shadow-sm ${highlight === t.id ? 'bg-green-50' : 'bg-white'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{t.name}</div>
                  <div className="text-xs text-stone-500">{t.id} · {t.category} · {t.condition}</div>
                </div>
                <ToolStatusBadge status={t.status} />
              </div>
              {t.holder_name && <div className="mt-1 text-sm text-stone-700">Holder: {t.holder_name}</div>}
              <Button variant="secondary" className="mt-3 w-full" onClick={() => setSelectedId(t.id)}>
                {canLog ? 'Update Status' : 'View'}
              </Button>
            </li>
          ))}
          {shown.length === 0 && <li className="py-8 text-center text-stone-500">No tools match.</li>}
        </ul>
      )}
      {tools && (
        <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm sm:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Tool ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Holder</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id} className={`border-t border-stone-100 ${highlight === t.id ? 'bg-green-50' : ''}`}>
                  <td className="px-4 py-3 font-mono text-xs">{t.id}</td>
                  <td className="px-4 py-3 font-medium">{t.name}</td>
                  <td className="px-4 py-3">{t.category}</td>
                  <td className="px-4 py-3">{t.condition}</td>
                  <td className="px-4 py-3"><ToolStatusBadge status={t.status} /></td>
                  <td className="px-4 py-3">{t.holder_name || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="secondary" className="px-3 py-1" onClick={() => setSelectedId(t.id)}>
                      {canLog ? 'Update Status' : 'View'}
                    </Button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No tools match.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <AddToolModal
          tools={tools || []}
          onClose={() => setAdding(false)}
          onSaved={async (tool) => {
            setAdding(false)
            setSearch('')
            setParams({})
            await load()
            setHighlight(tool.id)
            setTimeout(() => setHighlight(null), 6000)
          }}
        />
      )}
      {selected && (
        <ToolDetailModal tool={selected} staff={staff} canLog={canLog} onClose={() => setSelectedId(null)} onSaved={load} />
      )}
    </>
  )
}

// ---------- UC_1 Register Tool ----------
function AddToolModal({ tools, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', category: '', condition: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [duplicate, setDuplicate] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  function validate() {
    const e = {}
    if (!form.name.trim()) e.name = 'Tool name is required.'
    if (!form.category) e.category = 'Select a category.'
    if (!form.condition) e.condition = 'Select the condition.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function save(confirmedDuplicate = false) {
    setFormError(null)
    if (!validate()) return
    const existing = tools.find(
      (t) => t.name.trim().toLowerCase() === form.name.trim().toLowerCase() && t.category === form.category
    )
    if (existing && !confirmedDuplicate) {
      setDuplicate(existing)
      return
    }
    setBusy(true)
    const { data, error } = await api.registerTool(form)
    setBusy(false)
    if (error) {
      setDuplicate(null)
      setFormError(error.message)
      return
    }
    toast(`${data.name} registered as ${data.id}. Status: Available.`)
    onSaved(data)
  }

  return (
    <Modal title="Register Tool" onClose={onClose}>
      {duplicate ? (
        <div>
          <p className="mb-4 text-stone-700">
            A tool named <b>{duplicate.name}</b> ({duplicate.category}) is already registered as {duplicate.id}. Is this a
            separate unit?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDuplicate(null)}>Back</Button>
            <Button onClick={() => save(true)} disabled={busy}>Yes, register it</Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
          noValidate
        >
          <FormError message={formError} />
          <Field label="Tool name" error={errors.name}>
            <input className={inputClass(errors.name)} value={form.name} onChange={set('name')} placeholder="e.g. Garden Hoe" autoFocus />
          </Field>
          <Field label="Category" error={errors.category}>
            <select className={inputClass(errors.category)} value={form.category} onChange={set('category')}>
              <option value="">Select a category</option>
              {TOOL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Condition" error={errors.condition}>
            <select className={inputClass(errors.condition)} value={form.condition} onChange={set('condition')}>
              <option value="">Select the condition</option>
              {TOOL_CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <p className="mb-4 text-xs text-stone-500">The Tool ID is created automatically and the status starts as Available.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Tool'}</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

// ---------- UC_2 Update Tool Status ----------
function ToolDetailModal({ tool, staff, canLog, onClose, onSaved }) {
  const toast = useToast()
  const [history, setHistory] = useState(null)
  const [status, setStatus] = useState(tool.status)
  const [holderId, setHolderId] = useState(tool.holder_id || '')
  const [remarks, setRemarks] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  const loadHistory = useCallback(async () => {
    const { data, error } = await api.getToolHistory(tool.id)
    setHistory(error ? [] : data)
  }, [tool.id])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  async function save(e) {
    e.preventDefault()
    setFormError(null)
    const errs = {}
    if (status === 'In Use' && !holderId) errs.holder = 'Holder is required when the status is In Use.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (status === tool.status && (status !== 'In Use' || holderId === tool.holder_id)) {
      setFormError('No change to save: the tool already has this status.')
      return
    }
    setBusy(true)
    const { error } = await api.updateToolStatus(tool.id, { status, holderId, remarks })
    setBusy(false)
    if (error) {
      setFormError(error.message)
      return
    }
    const holder = staff.find((p) => p.id === holderId)
    toast(`${tool.id} ${tool.name} is now ${status}${status === 'In Use' && holder ? ` (holder: ${holder.full_name})` : ''}.`)
    setRemarks('')
    await onSaved()
    await loadHistory()
  }

  return (
    <Modal title={`${tool.id} · ${tool.name}`} onClose={onClose} wide>
      <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div><dt className="text-stone-500">Status</dt><dd><ToolStatusBadge status={tool.status} /></dd></div>
        <div><dt className="text-stone-500">Holder</dt><dd>{tool.holder_name || '—'}</dd></div>
        <div><dt className="text-stone-500">Category</dt><dd>{tool.category}</dd></div>
        <div><dt className="text-stone-500">Condition</dt><dd>{tool.condition}</dd></div>
        <div><dt className="text-stone-500">Acquired</dt><dd>{longDate(tool.date_acquired)}</dd></div>
        <div className="col-span-3"><dt className="text-stone-500">Latest remark</dt><dd>{tool.remarks || '—'}</dd></div>
      </dl>

      {canLog ? (
        <form onSubmit={save} className="mb-5 rounded-xl border border-stone-200 bg-stone-50 p-4" noValidate>
          <h3 className="mb-3 font-semibold">Update Status</h3>
          <FormError message={formError} />
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="New status">
              <select className={inputClass()} value={status} onChange={(e) => setStatus(e.target.value)}>
                {TOOL_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            {status === 'In Use' && (
              <Field label="Holder" error={errors.holder}>
                <select className={inputClass(errors.holder)} value={holderId} onChange={(e) => setHolderId(e.target.value)}>
                  <option value="">Select who has the tool</option>
                  {staff.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
              </Field>
            )}
          </div>
          <Field label="Remarks" hint="Where it will be used, what needs repair, etc.">
            <input className={inputClass()} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Canal clearing, Field 2" />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      ) : (
        <p className="mb-4 rounded-lg bg-stone-50 p-3 text-sm text-stone-600">Owners can view tools; workers and the foreman update their status.</p>
      )}

      <h3 className="mb-2 font-semibold">Status History</h3>
      {!history && <Loading />}
      {history?.length === 0 && <p className="text-sm text-stone-500">No status changes yet.</p>}
      {history?.length > 0 && (
        <ol className="space-y-2">
          {history.map((h) => (
            <li key={h.id} className="rounded-lg border border-stone-200 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-stone-500">{h.id}</span>
                {h.from_status && <ToolStatusBadge status={h.from_status} />}
                <span>→</span>
                <ToolStatusBadge status={h.to_status} />
                {h.holder_name && <span className="text-stone-600">holder: {h.holder_name}</span>}
              </div>
              <div className="mt-1 text-stone-700">{h.remarks || <span className="text-stone-400">No remarks</span>}</div>
              <div className="mt-1 text-xs text-stone-500">{h.changed_by_name} · {dateTime(h.changed_at)}</div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
