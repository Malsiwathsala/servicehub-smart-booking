import { useRef, useState } from 'react'
import { Link, Outlet, useOutletContext } from 'react-router'
import { Alert, Badge, Button, ErrorState, Skeleton } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { api } from '@/features/auth/authSession'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'

export const panel = 'min-w-0 space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5'
export const link = 'font-semibold text-primary underline decoration-transparent underline-offset-4 hover:decoration-current'

export default function AdminWorkspace() {
  const { user } = useAuth()
  return <Outlet key={user.id} context={user} />
}

export const useAdministrator = () => useOutletContext()

function adminRequest(method, userId, path, options) {
  return api[method](`admin/${path}`, { ...options, auth: true, expectedUserId: userId })
}

function load(key, signal) {
  const [id, path, query] = JSON.parse(key)
  return adminRequest('get', id, path, { signal, query })
}

export function useAdminResource(path, query) {
  const { id } = useAdministrator()
  return useDiscoveryResource(path ? JSON.stringify([id, path, query]) : null, load)
}

export function AdminResource({ state, label, children }) {
  if (state.status === 'loading') return <div role="status" className={panel}><span className="sr-only">Loading {label}</span><Skeleton className="h-6 w-2/3" /><Skeleton className="h-20" /></div>
  if (state.status === 'error') return <ErrorState title={state.error.status === 404 ? 'Record unavailable' : `Unable to load ${label}`} description="Check the requested record or try again." action={<Button onClick={state.retry}>Try again</Button>} />
  return state.status === 'success' ? children(state.data) : null
}

export function Heading({ title, description, parent, children }) {
  return <header className="space-y-3">
    {parent && <nav aria-label="Breadcrumb"><Link to={parent[0]} className={link}>{parent[1]}</Link><span aria-hidden="true"> / </span><span className="type-secondary" aria-current="page">{title}</span></nav>}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-2"><h1 className="type-page">{title}</h1>{description && <p className="type-secondary">{description}</p>}</div>
      {children}
    </div>
  </header>
}

export function DataTable({ label, columns, rows }) {
  if (!rows.length) return <p role="status" className={panel}>No {label.toLowerCase()} found.</p>
  return <div className="max-w-full overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full table-fixed text-left text-sm">
      <caption className="sr-only">{label}</caption>
      <thead className="border-b border-line bg-surface-muted"><tr>{columns.map(column => <th key={column} className="break-words p-2 font-semibold sm:p-3" scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(([id, ...values]) => <tr key={id} className="border-b border-line last:border-0">
        {values.map((value, index) => <td key={columns[index]} className="align-top [overflow-wrap:anywhere] p-2 sm:p-3">{value}</td>)}
      </tr>)}</tbody>
    </table>
  </div>
}

export function Details({ rows }) {
  return <dl className={`${panel} grid gap-4 sm:grid-cols-2`}>
    {rows.map(([name, value]) => <div className="min-w-0 [overflow-wrap:anywhere]" key={name}><dt className="type-secondary">{name}</dt><dd className="mt-1 font-medium">{value ?? '—'}</dd></div>)}
  </dl>
}

export function AdminStatus({ value }) {
  const variant = ['ACTIVE', 'PUBLIC', 'COMPLETED', 'CONFIRMED', 'UNRESTRICTED'].includes(value) ? 'success'
    : ['DISABLED', 'RESTRICTED', 'CANCELLED', 'REJECTED'].includes(value) ? 'error' : 'neutral'
  return <Badge variant={variant} className="!whitespace-normal [overflow-wrap:anywhere]">{value.toLowerCase().replaceAll('_', ' ')}</Badge>
}

export function instant(value, zone = 'UTC') {
  if (!value) return '—'
  const format = timeZone => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value))
  try { return <time dateTime={value}>{format(zone)} ({zone})</time> } catch { return <time dateTime={value}>{format('UTC')} (UTC)</time> }
}

export function money(value, currency) {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)} ${currency}`
}

export function useAdminMutation(onRecord) {
  const { id } = useAdministrator()
  const lock = useRef(false)
  const pending = useRef(null)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [notice, setNotice] = useState(null)
  const timed = () => ({ signal: AbortSignal.timeout(20000) })

  async function reconcile() {
    const current = pending.current
    try {
      const observed = await adminRequest('get', id, current.read, timed())
      onRecord(observed)
      setNotice({ variant: 'warning', text: 'The write response was interrupted. Review the current server record before making another change.' })
    } catch (error) {
      if (error.status !== 404 || !current.allowMissing) {
        setNotice({ variant: 'error', text: 'The server state could not be checked. Check again before making another change.' })
        return
      }
      onRecord(null)
      setNotice({ variant: 'warning', text: 'No category currently has that slug. Review the list before submitting again.' })
    }
    pending.current = null
    setBlocked(false)
  }

  async function run(action) {
    if (lock.current || pending.current) return
    lock.current = true
    setBusy(true)
    setNotice(null)
    try {
      const record = await adminRequest(action.method, id, action.path, { ...timed(), body: action.body })
      onRecord(record)
      setNotice({ variant: 'success', text: action.success })
    } catch (error) {
      if (!error.status || error.status >= 500 || error.status === 401) {
        pending.current = action
        setBlocked(true)
        await reconcile()
      } else {
        setNotice({ variant: 'error', text: error.code === 'CATEGORY_SLUG_EXISTS' ? 'That category slug is already in use.' : 'The server rejected the change. Check the values and your permissions.' })
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  async function check() {
    if (lock.current || !pending.current) return
    lock.current = true
    setBusy(true)
    try { await reconcile() } finally { lock.current = false; setBusy(false) }
  }

  return { run, busy, blocked, check, notice }
}

export function MutationFeedback({ write }) {
  return <>{write.notice && <Alert variant={write.notice.variant}>{write.notice.text}</Alert>}
    {write.blocked && <Button onClick={write.check} loading={write.busy} variant="outline">Check server record</Button>}</>
}
