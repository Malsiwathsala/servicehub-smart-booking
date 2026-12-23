import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/features/auth/AuthContext'
import { Alert, Button, Container, Spinner } from '@/components/ui'

export function safeReturnDestination(value) {
  if (typeof value !== 'string' || /[\\\u0000-\u0020]/.test(value)) return null
  const path = value.split(/[?#]/)[0]
  if (!/^\/(customer|provider|admin)(\/|$)/.test(path) ||
      /%|\/\//.test(path) || path.split('/').some(part => part === '.' || part === '..')) return null
  return value
}

export default function RequireRole({ role }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'initializing') {
    return <Container className="py-12"><Spinner label="Restoring session" /></Container>
  }
  if (auth.status === 'error') {
    return (
      <Container className="space-y-4 py-12">
        <Alert variant="error">Unable to restore your session.</Alert>
        <Button onClick={() => auth.restore().catch(() => {})}>Try again</Button>
      </Container>
    )
  }
  if (auth.status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ returnTo: safeReturnDestination(location.pathname + location.search + location.hash) }} />
  }
  return auth.role === role ? <Outlet /> : <Navigate to="/403" replace />
}
