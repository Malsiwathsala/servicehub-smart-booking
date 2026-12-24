import { NavLink } from 'react-router'

const variants = {
  default: {
    active: 'bg-primary-light font-semibold text-primary',
    inactive: 'font-medium text-muted hover:bg-neutral-light hover:text-foreground',
  },
  outline: {
    active: 'border border-primary bg-primary-light font-semibold text-primary',
    inactive: 'border border-control-border bg-surface font-semibold text-foreground hover:bg-neutral-light',
  },
  primary: {
    active: 'border border-secondary bg-secondary font-semibold text-surface underline underline-offset-4',
    inactive: 'border border-primary bg-primary font-semibold text-surface hover:border-primary-hover hover:bg-primary-hover',
  },
}

export default function NavigationLink({
  to,
  children,
  end = false,
  variant = 'default',
  className = '',
  onClick,
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        [
          'inline-flex min-h-11 items-center rounded-control px-3 py-2 text-sm transition-colors duration-ui motion-reduce:transition-none',
          variant === 'default' ? 'justify-start' : 'justify-center',
          isActive ? variants[variant].active : variants[variant].inactive,
          className,
        ].join(' ')
      }
    >
      {children}
    </NavLink>
  )
}
