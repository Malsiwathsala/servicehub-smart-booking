import { CircleCheck, TriangleAlert, CircleX, Info } from 'lucide-react'

const variants = {
  neutral: { classes: 'bg-neutral-light text-muted', Icon: null },
  success: { classes: 'bg-success-light text-success', Icon: CircleCheck },
  warning: { classes: 'bg-warning-light text-warning', Icon: TriangleAlert },
  error: { classes: 'bg-error-light text-error', Icon: CircleX },
  info: { classes: 'bg-info-light text-info', Icon: Info },
}

export default function Badge({ variant = 'neutral', children, className = '' }) {
  const { classes, Icon } = variants[variant]
  return (
    <span className={['inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-5', classes, className].join(' ')}>
      {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
      {children}
    </span>
  )
}
