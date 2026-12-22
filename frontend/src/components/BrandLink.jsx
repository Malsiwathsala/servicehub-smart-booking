import { Link } from 'react-router'

export default function BrandLink() {
  return (
    <Link
      to="/"
      className="text-2xl font-bold tracking-tight text-teal-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-400"
    >
      Serviva
    </Link>
  )
}
