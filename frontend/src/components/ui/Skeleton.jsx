export default function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={['h-4 rounded-control bg-line animate-pulse motion-reduce:animate-none', className].join(' ')}
    />
  )
}
