import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../lib/farmstockApi'
import { Button, Field, FormError, inputClass } from '../components/ui'
import { Logo } from '../components/Layout'

export default function Login() {
  const { session, profile, profileError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // After login each role lands on its home page (Dashboard or Inventory)
  if (session && profile) return <Navigate to="/" replace />

  async function submit(e) {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    const { error } = await api.signIn(email, password)
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-green-50 to-stone-100 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <Logo className="mb-1 text-2xl" />
        <p className="mb-6 text-sm text-stone-600">Farm inventory for tools, feeds, seeds and supplies.</p>
        <FormError message={error || profileError} />
        <Field label="Email">
          <input type="email" autoComplete="username" className={inputClass()} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" className={inputClass()} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" className="mt-2 w-full py-2.5" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </div>
  )
}
