import { NavLink } from 'react-router'

export default function NavigationLink({ to, children, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        [
          'rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400',
          isActive
            ? 'bg-teal-950 text-teal-200'
            : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100',
        ].join(' ')
      }
    >
      {children}
    </NavLink>
  )
}
