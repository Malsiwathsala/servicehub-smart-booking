import { Inbox } from 'lucide-react'

export default function EmptyState({ title, description, icon: Icon = Inbox, action, className = '' }) {
  return (
    <div className={['flex flex-col items-center gap-3 rounded-panel border border-dashed border-line px-5 py-10 text-center', className].join(' ')}>
      <span className="rounded-panel bg-neutral-light p-3 text-muted">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <h3 className="type-card">{title}</h3>
      {description && <p className="type-secondary max-w-reading">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
