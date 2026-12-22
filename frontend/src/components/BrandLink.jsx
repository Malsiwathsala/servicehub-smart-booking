import { Link } from 'react-router'

export default function BrandLink({ showTagline = false }) {
  return (
    <Link
      to="/"
      className="inline-flex flex-col rounded-control text-primary hover:text-primary-hover"
    >
      <span className="text-2xl font-bold tracking-tight">Serviva</span>
      {showTagline && <span className="type-caption font-normal">Better services. Easier life.</span>}
    </Link>
  )
}
