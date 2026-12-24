import { UserRound } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'

export default function CustomerAccountPage() {
  const { user } = useAuth()
  const joined = Date.parse(user.createdAt)
  return (
    <section className="max-w-reading space-y-5">
      <h1 className="type-page">My account</h1>
      <div className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-7">
        <UserRound aria-hidden="true" className="h-6 w-6 text-primary" />
        <dl className="grid gap-5 sm:grid-cols-2">
          <div><dt className="type-secondary">Display name</dt><dd className="font-semibold">{user.displayName}</dd></div>
          <div><dt className="type-secondary">Email address</dt><dd className="font-semibold">{user.email}</dd></div>
          <div><dt className="type-secondary">Account role</dt><dd className="font-semibold">Customer</dd></div>
          {Number.isFinite(joined) && <div><dt className="type-secondary">Member since</dt><dd className="font-semibold"><time dateTime={user.createdAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(joined)}</time></dd></div>}
        </dl>
        <p className="type-secondary">Account details are read-only here.</p>
      </div>
    </section>
  )
}
