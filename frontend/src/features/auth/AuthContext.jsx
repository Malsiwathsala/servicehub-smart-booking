import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import { authSession } from './authSession'

const AuthContext = createContext(null)

export function AuthProvider({ children, session = authSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  useEffect(() => {
    session.initialize().catch(() => {})
  }, [session])
  return (
    <AuthContext.Provider value={{
      ...state,
      role: state.user?.role,
      login: session.login,
      register: session.register,
      logout: session.logout,
      restore: session.restore,
      getCurrentUser: session.getCurrentUser,
      requireReauthentication: session.requireReauthentication,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth requires AuthProvider.')
  return auth
}
