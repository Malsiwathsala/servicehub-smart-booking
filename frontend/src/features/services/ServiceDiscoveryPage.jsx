import { useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Alert, Button, EmptyState, ErrorState, Input, Select, Skeleton } from '@/components/ui'
import ServiceCard from './ServiceCard'
import ServiceFilters from './ServiceFilters'
import useDiscoveryResource from './useDiscoveryResource'
import { loadCategories, loadServices } from './servicesApi'
import { PAGE_SIZE, parseServiceQuery, serviceSearchParams, sortOptions } from './serviceQueryParams'

function SearchBar({ initial, resetVersion, onSearch }) {
  const [value, setValue] = useState(initial)
  useEffect(() => { setValue(initial) }, [initial, resetVersion])
  return (
    <form aria-label="Search services" onSubmit={event => { event.preventDefault(); onSearch(value.trim()) }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <Input label="Search services" type="search" name="q" leadingIcon={Search} placeholder="e.g. Home cleaning" maxLength={200} value={value} onChange={event => setValue(event.target.value)} />
      </div>
      <Button type="submit" leadingIcon={Search}>Search</Button>
    </form>
  )
}

function ServiceSkeletons() {
  return (
    <div aria-label="Loading services" role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <span className="sr-only">Loading services</span>
      {Array.from({ length: PAGE_SIZE }, (_, index) => (
        <div key={index} className="space-y-4 rounded-panel border border-line bg-surface p-5" aria-hidden="true">
          <Skeleton className="h-20" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="w-1/2" />
          <Skeleton className="h-12" />
          <Skeleton className="w-2/3" />
          <Skeleton className="h-11" />
        </div>
      ))}
    </div>
  )
}

function Pagination({ page, totalPages, onPage }) {
  if (totalPages <= 1) return null
  const first = Math.max(0, Math.min(page - 1, totalPages - 3))
  const numbers = Array.from({ length: Math.min(3, totalPages) }, (_, index) => first + index)
  return (
    <nav aria-label="Service pagination" className="mt-7 flex flex-wrap items-center justify-center gap-2">
      <Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
      {numbers.map(number => (
        <Button key={number} variant={number === page ? 'primary' : 'outline'} aria-current={number === page ? 'page' : undefined} aria-label={'Page ' + (number + 1)} onClick={() => onPage(number)}>{number + 1}</Button>
      ))}
      <Button variant="outline" disabled={page >= totalPages - 1} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  )
}

function ActiveFilters({ query, categories, onRemove }) {
  const category = categories.find(item => item.id === query.categoryId)
  const entries = [
    ['q', query.q && 'Search: ' + query.q],
    ['categoryId', query.categoryId && (category?.name || 'Selected category')],
    ['providerId', query.providerId && 'Provider filter'],
    ['location', query.location && 'Location: ' + query.location],
    ['minPrice', query.minPrice && 'Min: ' + query.minPrice],
    ['maxPrice', query.maxPrice && 'Max: ' + query.maxPrice],
    ['currency', query.currency],
    ['minRating', query.minRating && query.minRating + ' stars or higher'],
  ].filter(([, label]) => label)
  if (!entries.length) return null
  return (
    <div aria-label="Active filters" className="flex flex-wrap gap-2">
      {entries.map(([key, label]) => (
        <Button key={key} variant="outline" size="sm" className="max-w-full" aria-label={'Remove filter ' + label} onClick={() => onRemove(key)}>
          <span className="min-w-0 break-all text-left">{label}</span><X className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Button>
      ))}
    </div>
  )
}

export default function ServiceDiscoveryPage() {
  const [params, setParams] = useSearchParams()
  const { query, invalid } = parseServiceQuery(params)
  const search = serviceSearchParams(query).toString()
  const results = useDiscoveryResource(search, loadServices)
  const categories = useDiscoveryResource('categories', loadCategories)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [clearRevision, setClearRevision] = useState(0)
  const filterId = useId()
  const filterToggle = useRef(null)
  const resultsHeading = useRef(null)

  function update(changes, resetPage = true) {
    const next = serviceSearchParams({ ...query, ...(resetPage ? { page: 0 } : {}), ...changes })
    if (next.toString() !== params.toString()) setParams(next)
  }

  function clear() {
    setClearRevision(previous => previous + 1)
    if (params.toString()) setParams({})
  }

  function apply(filters) {
    update(filters)
    if (filtersOpen) {
      setFiltersOpen(false)
      filterToggle.current?.focus()
    }
  }

  const page = results.data
  const outOfRange = page && query.page > 0 && (page.totalPages === 0 || query.page >= page.totalPages)
  return (
    <section className="space-y-5 sm:space-y-7">
      <div className="space-y-2">
        <h1 className="type-display">Explore services</h1>
        <p className="type-body text-muted">Find the right service and provider for your everyday needs.</p>
      </div>
      <div className="rounded-panel border border-line bg-surface p-4 sm:p-5">
        <SearchBar resetVersion={clearRevision} initial={query.q} onSearch={q => update({ q })} />
      </div>
      {invalid && <Alert variant="warning">Some invalid URL filters were ignored. Clear filters to start again.</Alert>}
      <div className="grid items-start gap-4 lg:gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Button ref={filterToggle} variant="outline" leadingIcon={SlidersHorizontal} className="w-full lg:hidden" aria-expanded={filtersOpen} aria-controls={filterId} onClick={() => setFiltersOpen(open => !open)}>
            {filtersOpen ? 'Hide filters' : 'Show filters'}
          </Button>
          <aside id={filterId} className={(filtersOpen ? 'block' : 'hidden') + ' rounded-panel border border-line bg-surface p-4 lg:block'}>
            <ServiceFilters resetVersion={clearRevision} query={query} categories={categories} onApply={apply} onClear={clear} />
          </aside>
        </div>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 ref={resultsHeading} tabIndex={-1} className="type-section">Services</h2>
              <p role="status" aria-live="polite" className="type-secondary">
                {results.status === 'loading' ? 'Loading results...' : results.status === 'error' ? 'Results unavailable' : page.totalItems + (page.totalItems === 1 ? ' service found' : ' services found')}
              </p>
            </div>
            <div className="w-full sm:w-48">
              <Select label="Sort by" value={query.sort + ':' + query.direction} onChange={event => {
                const [sort, direction] = event.target.value.split(':')
                update({ sort, direction })
              }}>
                {sortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            </div>
          </div>
          {query.sort === 'price' && !query.currency && <p className="type-caption">Price order compares listed amounts without currency conversion.</p>}
          <ActiveFilters query={query} categories={categories.data || []} onRemove={key => update({ [key]: '' })} />
          {results.status === 'loading' && <ServiceSkeletons />}
          {results.status === 'error' && <ErrorState title="Unable to load services" description="Check your connection and try again. Your filters will be preserved." action={<Button onClick={results.retry}>Retry services</Button>} />}
          {page && outOfRange && <EmptyState title="This page is outside the available results" description="Go to the first page to continue browsing." action={<Button onClick={() => update({ page: 0 }, false)}>First page</Button>} />}
          {page && !outOfRange && (page.items.length === 0
            ? <EmptyState title="No services found" description="Try a different search or clear your filters to see more services." action={<Button onClick={clear}>Clear filters</Button>} />
            : <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {page.items.map(service => <ServiceCard key={service.id} service={service} />)}
                </div>
                <p className="type-secondary text-center">Page {page.page + 1} of {page.totalPages}</p>
                <Pagination page={page.page} totalPages={page.totalPages} onPage={next => { resultsHeading.current?.focus(); update({ page: next }, false) }} />
              </>)}
        </div>
      </div>
    </section>
  )
}
