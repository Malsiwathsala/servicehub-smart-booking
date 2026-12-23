import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

export default function CatalogBreadcrumbs({ current }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li><Link to="/" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">Home</Link></li>
        <li className="flex items-center gap-2">
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          <Link to="/services" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">Services</Link>
        </li>
        <li aria-current="page" className="flex min-w-0 max-w-full items-center gap-2">
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words text-foreground">{current}</span>
        </li>
      </ol>
    </nav>
  )
}
