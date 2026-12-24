import Spinner from './Spinner'

const variants = {
  primary: 'border-primary bg-primary text-surface hover:border-primary-hover hover:bg-primary-hover',
  secondary: 'border-secondary bg-secondary text-surface hover:border-primary-hover hover:bg-primary-hover',
  outline: 'border-control-border bg-surface text-foreground hover:bg-neutral-light',
  ghost: 'border-transparent bg-transparent text-primary hover:bg-primary-light',
  destructive: 'border-error bg-error text-surface hover:border-error-hover hover:bg-error-hover',
}

const sizes = {
  sm: 'min-h-9 gap-1.5 px-3 py-1.5 text-sm',
  md: 'min-h-11 gap-2 px-4 py-2 text-sm',
  lg: 'min-h-12 gap-2 px-5 py-3 text-base',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'inline-flex min-w-9 items-center justify-center rounded-control border font-semibold transition-colors duration-ui motion-reduce:transition-none',
        'disabled:cursor-not-allowed disabled:border-line disabled:bg-neutral-light disabled:text-muted',
        variants[variant],
        sizes[size],
        className,
      ].join(' ')}
    >
      {loading ? (
        <Spinner size="sm" decorative />
      ) : (
        LeadingIcon && <LeadingIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
      )}
      {children}
      {TrailingIcon && <TrailingIcon aria-hidden="true" className="h-4 w-4 shrink-0" />}
    </button>
  )
}
