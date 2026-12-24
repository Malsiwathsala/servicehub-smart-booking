import { ArrowRight, Clock3, MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { StarRating } from '@/features/reviews/ReviewComponents'
import { formatPrice, formatDuration, serviceCategoryIcon, serviceLocation } from './servicePresentation'

export default function ServiceCard({ service }) {
  const Icon = serviceCategoryIcon(service.categorySlug)
  const price = formatPrice(service.price, service.currency)
  const duration = formatDuration(service.durationMinutes)
  const location = serviceLocation(service)
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-panel border border-line bg-surface">
      <div className="flex min-h-20 items-center gap-3 bg-primary-light px-4 py-3">
        <span className="rounded-panel border border-line bg-surface p-3 text-primary">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </span>
        {service.categoryName && <span className="min-w-0 break-words text-sm font-semibold text-secondary">{service.categoryName}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="type-section break-words">{service.name}</h3>
          {service.providerName && <p className="type-secondary mt-1 break-words">{service.providerName}</p>}
        </div>
        {service.description && <p className="line-clamp-3 break-words text-sm leading-6 text-muted">{service.description}</p>}
        <StarRating averageRating={service.averageRating} reviewCount={service.reviewCount} />
        <div className="mt-auto space-y-2 text-sm text-muted">
          {duration && <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />{duration}</p>}
          {location && <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{location}</span></p>}
        </div>
        <div className="mt-2 flex flex-col items-start gap-1 border-t border-line pt-3">
          {price && <p className="break-words text-base font-bold text-secondary">{price}</p>}
          <Link to={'/services/' + service.id} aria-label={'View details for ' + service.name} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">
            View details <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}
