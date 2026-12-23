import { useAuth } from './AuthContext'
import NavigationLink from '@/components/NavigationLink'
import { Button, Spinner } from '@/components/ui'

const dashboards = { CUSTOMER: '/customer/dashboard', PROVIDER: '/provider/dashboard', ADMIN: '/admin/dashboard' }

export default function AccountLinks({ onClick, dashboard = true }) {
  const auth = useAuth()
  if (auth.status === 'initializing') return <Spinner label="Restoring session" />
  if (auth.status === 'error') {
    return <Button variant="outline" onClick={() => auth.restore().catch(() => {})}>Retry session</Button>
  }
  if (auth.isLoggingOut) return <Button loading>Logging out</Button>
  if (auth.status === 'authenticated') {
    return (
      <>
        {dashboard && <NavigationLink to={dashboards[auth.role]} onClick={onClick}>Dashboard</NavigationLink>}
        <span className="max-w-28 truncate text-sm text-muted" title={auth.user.displayName}>{auth.user.displayName}</span>
        <Button variant="outline" onClick={() => auth.logout()}>Log out</Button>
      </>
    )
  }
  return (
    <>
      {auth.logoutError && (
        <div role="alert" className="text-sm text-error">
          Signed out locally. Server logout could not be confirmed.
          <Button variant="ghost" onClick={() => auth.logout()}>Retry logout</Button>
        </div>
      )}
      <NavigationLink to="/login" variant="outline" onClick={onClick}>Log in</NavigationLink>
      <NavigationLink to="/register" variant="primary" onClick={onClick}>Get started</NavigationLink>
    </>
  )
}
