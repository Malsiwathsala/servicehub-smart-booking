import { CircleAlert } from 'lucide-react'

export default function ErrorState({ title = 'Something went wrong', description, action, className = '' }) {
  return (
    <div className={['rounded-panel border border-error bg-error-light px-5 py-6 text-center text-error', className].join(' ')}>
      <div role="alert" className="flex flex-col items-center gap-2">
        <CircleAlert aria-hidden="true" className="h-6 w-6" />
        <h3 className="type-card">{title}</h3>
        {description && <p className="max-w-reading text-sm leading-6">{description}</p>}
      </div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
