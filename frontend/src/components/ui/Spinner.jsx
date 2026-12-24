import { LoaderCircle } from 'lucide-react'

const sizes = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-8 w-8' }

export default function Spinner({ size = 'md', label = 'Loading', decorative = false, className = '' }) {
  return (
    <span
      role={decorative ? undefined : 'status'}
      aria-hidden={decorative || undefined}
      className={['inline-flex shrink-0 items-center justify-center', className].join(' ')}
    >
      <LoaderCircle aria-hidden="true" className={sizes[size] + ' animate-spin motion-reduce:animate-none'} />
      {!decorative && <span className="sr-only">{label}</span>}
    </span>
  )
}
