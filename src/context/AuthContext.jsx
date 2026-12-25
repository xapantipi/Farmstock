import { createContext, useContext, useEffect, useState } from 'react'
import * as api from '../lib/farmstockApi'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState(null)

  useEffect(() => {
    api.getSession().then(setSession)
    return api.onAuthChange(setSession)
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!session?.user) {
      setProfile(null)
      return
    }
    api.getMyProfile(session.user.id).then(({ data, error }) => {
      if (cancelled) return
      setProfile(data)
      setProfileError(error?.message || null)
      if (error) api.signOut()
    })
    return () => {
      cancelled = true
    }
  }, [session?.user?.id])

  const value = {
    session,
    profile,
    profileError,
    loading: session === undefined || (session && !profile && !profileError),
    role: profile?.role,
    isWorker: profile?.role === 'worker',
    isForeman: profile?.role === 'foreman',
    isOwner: profile?.role === 'owner',
    canLog: ['worker', 'foreman'].includes(profile?.role), // stock in/out, tools
    canManage: ['foreman', 'owner'].includes(profile?.role), // dashboard, thresholds, reports
    signOut: api.signOut,
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
