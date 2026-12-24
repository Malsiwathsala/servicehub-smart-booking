import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useOutletContext } from 'react-router'
import { Alert, Button, ErrorState, Skeleton } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { appointmentLink } from '@/features/customer/CustomerAppointmentList'
import { loadProfile } from './providerApi'

export const panel = 'min-w-0 space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5'

export default function ProviderWorkspace() {
  const { user } = useAuth()
  return <ProviderScope key={user.id} user={user} />
}

function ProviderScope({ user }) {
  const request = useDiscoveryResource(user.id, loadProfile)
  const [saved, setProfile] = useState(undefined)
  const profile = saved === undefined ? request : { status: 'success', data: saved }
  return <Outlet context={{ user, profile, setProfile }} />
}

export const useProvider = () => useOutletContext()

export function ProviderReady({ children }) {
  const { profile } = useProvider()
  return <Resource resource={profile} label="business profile">{data => data ? children(data) : (
    <section className={panel}><h1 className="type-page">Set up your business</h1><p className="type-secondary">Create a business profile before adding services, setting availability, or managing appointments.</p><Link className={appointmentLink} to="/provider/profile">Create business profile</Link></section>
  )}</Resource>
}

export function Resource({ resource, label, children }) {
  if (resource.status === 'loading') return <div role="status" className={panel}><span className="sr-only">Loading {label}</span><Skeleton className="h-6 w-2/3" /><Skeleton className="h-16" /></div>
  if (resource.status === 'error') return <ErrorState title={resource.error.status === 404 ? 'Record unavailable' : `Unable to load ${label}`} description={resource.error.status === 404 ? 'This record is unavailable to your account.' : 'Try again to retrieve the current information.'} action={<Button onClick={resource.retry}>Try again</Button>} />
  return resource.status === 'success' ? children(resource.data) : null
}

export function Pager({ data, page, onPage }) {
  if (page === 0 && data.totalPages <= 1) return null
  return <nav className="flex flex-wrap items-center gap-3" aria-label="Result pages"><Button disabled={!page} onClick={() => onPage(page - 1)} variant="outline">Previous</Button><p className="type-secondary">Page {page + 1} of {data.totalPages || 1}</p><Button disabled={page + 1 >= data.totalPages} onClick={() => onPage(page + 1)} variant="outline">Next</Button></nav>
}

export function writeError(error) {
  if (error.code === 'AVAILABILITY_CONFLICT') return 'This change conflicts with an active appointment. Adjust the availability or resolve the affected appointment first.'
  if (error.code === 'SERVICE_ARCHIVED') return 'This service has been archived and can no longer be changed.'
  if (error.status === 401) return 'Your session expired. Sign in again and check the current information before retrying.'
  if (error.status === 403 || error.status === 404) return 'This record is unavailable to your account.'
  if (error.status === 400) return 'The server rejected the change. Check the values and current requirements.'
  if (error.status === 409) return 'The change conflicts with the current record. Refresh and review it.'
  return 'The response could not be verified. Check the current record before trying again.'
}

export function useProviderWrite() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  async function run(task, success, onError) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setNotice(null)
    try {
      await task()
      if (success) setNotice({ variant: 'success', text: success })
    } catch (error) {
      const message = onError ? await onError(error) : null
      setNotice({ variant: 'error', text: message || writeError(error) })
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, run, notice, setNotice }
}

export function Notice({ notice }) {
  return notice && <Alert variant={notice.variant}>{notice.text}</Alert>
}

export function useUnsavedWarning(dirty) {
  useEffect(() => {
    if (!dirty) return
    const warn = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}
