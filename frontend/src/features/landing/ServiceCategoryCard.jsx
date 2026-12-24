import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'

export default function ServiceCategoryCard({ category }) {
  const Icon = category.icon

  return (
    <Link
      to={{ pathname: '/services', search: '?' + new URLSearchParams({ categoryId: category.id }).toString() }}
      className="group flex h-full min-w-0 flex-col rounded-panel border border-line bg-surface p-5 transition-colors duration-ui hover:border-primary hover:shadow-subtle motion-reduce:transition-none"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-panel bg-primary-light text-primary">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" />
      </div>
      <h3 className="type-card mt-4 group-hover:text-primary">{category.name}</h3>
      <p className="type-secondary mt-2">{category.description}</p>
    </Link>
  )
}
