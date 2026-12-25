import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../lib/farmstockApi'
import { ROLE_LABEL } from '../lib/format'

export function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold text-green-900 ${className}`}>
      <img src="/favicon.svg" alt="" className="h-7 w-7" />
      FarmStock
    </span>
  )
}

export default function Layout() {
  const { profile, canManage, signOut } = useAuth()
  const location = useLocation()
  const [lowCount, setLowCount] = useState(0)

  // UC_5: the low-stock alert is visible to every logged-in user, on every page
  useEffect(() => {
    const refresh = () => api.getLowStockItems().then(({ data }) => setLowCount(data?.length || 0))
    refresh()
    window.addEventListener('farmstock:stock-changed', refresh)
    return () => window.removeEventListener('farmstock:stock-changed', refresh)
  }, [location.pathname, location.key])

  const links = [
    canManage && { to: '/dashboard', label: 'Dashboard' },
    { to: '/inventory', label: 'Inventory' },
    { to: '/tools', label: 'Tools' },
    canManage && { to: '/reports', label: 'Reports' },
  ].filter(Boolean)

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/">
            <Logo />
          </Link>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                    isActive ? 'bg-green-800 text-white' : 'text-stone-700 hover:bg-stone-100'
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {lowCount > 0 && (
              <Link
                to="/inventory?filter=low"
                className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                title="Items below their low-stock threshold"
              >
                ⚠ {lowCount} low stock
              </Link>
            )}
            <div className="hidden text-right text-sm leading-tight sm:block">
              <div className="font-semibold text-stone-900">{profile?.full_name}</div>
              <div className="text-xs text-stone-500">{ROLE_LABEL[profile?.role]}</div>
            </div>
            <button onClick={signOut} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100">
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
