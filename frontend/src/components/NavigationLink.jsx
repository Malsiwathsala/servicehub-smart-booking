import { NavLink } from 'react-router'

export default function NavigationLink({ to, children, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        [
          'inline-flex min-h-11 items-center rounded-control px-3 py-2 text-sm font-medium transition-colors duration-ui motion-reduce:transition-none',
          isActive
            ? 'bg-primary-light text-primary font-semibold'
            : 'text-muted hover:bg-neutral-light hover:text-foreground',
        ].join(' ')
      }
    >
      {children}
    </NavLink>
  )
}
