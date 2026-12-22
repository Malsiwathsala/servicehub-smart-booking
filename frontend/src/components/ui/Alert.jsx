import { CircleCheck, TriangleAlert, CircleX, Info } from 'lucide-react'

const variants = {
  success: { classes: 'border-success bg-success-light text-success', Icon: CircleCheck },
  warning: { classes: 'border-warning bg-warning-light text-warning', Icon: TriangleAlert },
  error: { classes: 'border-error bg-error-light text-error', Icon: CircleX },
  info: { classes: 'border-info bg-info-light text-info', Icon: Info },
}

export default function Alert({ variant = 'info', title, children, className = '' }) {
  const { classes, Icon } = variants[variant]

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={['flex items-start gap-3 rounded-panel border p-4 text-sm leading-6', classes, className].join(' ')}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
    </div>
  )
}
