import { Link, useParams } from 'react-router'
import PlaceholderPage from '@/components/PlaceholderPage'

export function ServicesPage() {
  return (
    <PlaceholderPage
      title="Services"
      description="Service discovery, search and filters will be implemented in a later milestone."
    />
  )
}

export function ServiceDetailsPage() {
  const { serviceId } = useParams()

  return (
    <PlaceholderPage title="Service details" description="Service information and availability will appear here.">
      <p className="break-all text-sm text-muted">Service reference: {serviceId}</p>
      <Link to="/services" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        Back to services
      </Link>
    </PlaceholderPage>
  )
}

export function ProviderDetailsPage() {
  const { providerId } = useParams()

  return (
    <PlaceholderPage title="Provider details" description="The public provider profile will appear here.">
      <p className="break-all text-sm text-muted">Provider reference: {providerId}</p>
      <Link to="/services" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        Back to services
      </Link>
    </PlaceholderPage>
  )
}
