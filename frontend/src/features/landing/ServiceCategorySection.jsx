import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import ServiceCategoryCard from './ServiceCategoryCard'
import { serviceCategories } from './serviceCategories'

export default function ServiceCategorySection() {
  return (
    <section aria-labelledby="categories-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="categories-heading" className="type-page">Explore service categories</h2>
          <p className="type-secondary mt-2">From everyday essentials to specialist assistance.</p>
        </div>
        <Link
          to="/services"
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-semibold text-primary hover:underline"
        >
          View all services <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {serviceCategories.map((category) => (
          <ServiceCategoryCard key={category.id} category={category} />
        ))}
      </div>
    </section>
  )
}
