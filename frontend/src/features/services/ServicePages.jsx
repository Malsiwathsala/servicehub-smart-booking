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
      <p className="break-all text-sm text-slate-400">Service reference: {serviceId}</p>
      <Link to="/services" className="mt-4 inline-block text-sm text-teal-300 hover:underline">
        Back to services
      </Link>
    </PlaceholderPage>
  )
}

export function ProviderDetailsPage() {
  const { providerId } = useParams()

  return (
    <PlaceholderPage title="Provider details" description="The public provider profile will appear here.">
      <p className="break-all text-sm text-slate-400">Provider reference: {providerId}</p>
      <Link to="/services" className="mt-4 inline-block text-sm text-teal-300 hover:underline">
        Back to services
      </Link>
    </PlaceholderPage>
  )
}
