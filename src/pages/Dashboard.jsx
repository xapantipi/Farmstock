import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../lib/farmstockApi'
import { dateTime, longDate, qty } from '../lib/format'
import { Button, Card, ErrorBox, Loading, PageHeader, ToolStatusBadge } from '../components/ui'
import AccessDenied from './AccessDenied'

const TOOL_TILE = {
  Available: 'border-green-200 bg-green-50 text-green-900',
  'In Use': 'border-sky-200 bg-sky-50 text-sky-900',
  'Under Repair': 'border-amber-200 bg-amber-50 text-amber-900',
  Lost: 'border-red-200 bg-red-50 text-red-900',
}

export default function Dashboard() {
  const { canManage, profile } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [denied, setDenied] = useState(false)
  const [loadMs, setLoadMs] = useState(null)

  const load = useCallback(async () => {
    const started = performance.now()
    const result = await api.getDashboard()
    setLoadMs(performance.now() - started)
    if (result.error?.code === 'denied') setDenied(true)
    else if (result.error) setError(result.error.message)
    else {
      setData(result.data)
      setError(null)
    }
  }, [])

  useEffect(() => {
    if (canManage) load()
  }, [canManage, load])

  // UC_7 alternative flow: workers cannot open the dashboard (checked in the app and in the database)
  if (!canManage || denied) return <AccessDenied what="the dashboard" />

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Good day, ${profile?.full_name}. Here is the farm at a glance.`}
        actions={<Button variant="secondary" onClick={load}>Refresh</Button>}
      />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Tools by status" className="lg:col-span-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {data.toolStatus.map((s) => (
                <Link
                  key={s.status}
                  to={`/tools?status=${encodeURIComponent(s.status)}`}
                  className={`rounded-xl border p-3 transition hover:shadow ${TOOL_TILE[s.status]}`}
                >
                  <div className="text-3xl font-bold tabular-nums">{s.tool_count}</div>
                  <div className="text-sm font-medium">{s.status}</div>
                </Link>
              ))}
            </div>
          </Card>

          <Card title="Low stock" action={<Link to="/inventory?filter=low" className="text-sm font-medium text-green-800">View all</Link>}>
            {data.lowStock.length === 0 ? (
              <p className="text-sm text-green-800">All items are above their threshold.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.lowStock.map((i) => (
                  <li key={i.id} className="flex justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                    <span className="font-medium">{i.name}</span>
                    <span className="tabular-nums">{qty(i.current_qty)} / {i.low_stock_threshold} {i.unit}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Stock by category">
            <ul className="divide-y divide-stone-100 text-sm">
              {data.stockByCategory.map((c) => (
                <li key={c.category}>
                  <Link to={`/inventory?category=${encodeURIComponent(c.category)}`} className="flex justify-between py-2 hover:text-green-800">
                    <span className="font-medium">{c.category}</span>
                    <span className="text-stone-600">
                      {c.item_count} items
                      {c.low_stock_count > 0 && <span className="ml-2 font-semibold text-amber-700">{c.low_stock_count} low</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Recent stock transactions" className="lg:col-span-2 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-2">Date</th>
                  <th className="py-2">Item</th>
                  <th className="py-2">Type</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 pl-3">Supplier / Purpose</th>
                  <th className="py-2">By</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((t) => (
                  <tr key={t.id} className="border-t border-stone-100">
                    <td className="py-2">{longDate(t.txn_date)}</td>
                    <td className="py-2 font-medium">{t.item_name}</td>
                    <td className={`py-2 font-semibold ${t.txn_type === 'IN' ? 'text-green-800' : 'text-red-700'}`}>{t.txn_type}</td>
                    <td className="py-2 text-right tabular-nums">{qty(t.quantity)} {t.unit}</td>
                    <td className="py-2 pl-3">{t.supplier_or_purpose}</td>
                    <td className="py-2">{t.recorded_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="Recent tool status changes" className="lg:col-span-3">
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {data.toolChanges.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 px-3 py-2">
                  <span className="font-mono text-xs">{h.tool_id}</span>
                  <ToolStatusBadge status={h.to_status} />
                  <span className="text-stone-600">{h.remarks}</span>
                  <span className="ml-auto text-xs text-stone-500">{h.changed_by_name} · {dateTime(h.changed_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      {data && loadMs !== null && (
        <p className="mt-4 text-right text-xs text-stone-500">Loaded in {(loadMs / 1000).toFixed(2)} s</p>
      )}
    </>
  )
}
