import { useNavigate } from 'react-router'
import { Search, ArrowRight } from 'lucide-react'
import { Button, Input } from '@/components/ui'
import heroImage from '@/assets/serviva-service-illustration.svg'

export default function HeroSection() {
  const navigate = useNavigate()

  function handleSearch(event) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get('q') || '').trim()
    const search = query ? '?' + new URLSearchParams({ q: query }).toString() : ''
    navigate({ pathname: '/services', search })
  }

  return (
    <section aria-labelledby="hero-heading" className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
      <div className="min-w-0">
        <h1
          id="hero-heading"
          className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl xl:text-6xl"
        >
          Better services.<br />{' '}
          <span className="text-primary">Easier life.</span>
        </h1>
        <p className="type-body mt-5 max-w-reading text-muted">
          Find the right service for your everyday needs, choose a provider, and request an
          appointment at a time that works for you.
        </p>
        <form onSubmit={handleSearch} aria-label="Find services" className="mt-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Input
                type="search"
                name="q"
                label="What service are you looking for?"
                placeholder="e.g. Home cleaning"
                leadingIcon={Search}
                maxLength={200}
                className="min-h-12"
              />
            </div>
            <Button type="submit" size="lg" trailingIcon={ArrowRight} className="shrink-0">
              Find services
            </Button>
          </div>
        </form>
      </div>
      <img
        src={heroImage}
        alt="Illustration of service discovery, appointment scheduling and home maintenance, with a search symbol, calendar, house and tool."
        width={1200}
        height={900}
        fetchPriority="high"
        loading="eager"
        decoding="async"
        className="aspect-[4/3] h-auto w-full rounded-panel border border-line object-cover"
      />
    </section>
  )
}
