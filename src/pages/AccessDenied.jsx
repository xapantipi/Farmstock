import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'

export default function AccessDenied({ what }) {
  const navigate = useNavigate()
  useEffect(() => {
    const timer = setTimeout(() => navigate('/inventory', { replace: true }), 4000)
    return () => clearTimeout(timer)
  }, [navigate])
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center" role="alert">
      <h1 className="mb-2 text-xl font-bold text-red-800">Access denied</h1>
      <p className="mb-4 text-red-900">Only the Farm Foreman and the Farm Owner can open {what}.</p>
      <p className="text-sm text-red-800">
        Taking you to the <Link to="/inventory" className="font-semibold underline">Inventory</Link> page…
      </p>
    </div>
  )
}
