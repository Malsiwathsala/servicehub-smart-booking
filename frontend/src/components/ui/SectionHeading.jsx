export default function SectionHeading({ as: Heading = 'h2', title, description, action, className = '' }) {
  return (
    <div className={['flex flex-wrap items-start justify-between gap-3', className].join(' ')}>
      <div className="min-w-0">
        <Heading className="type-section">{title}</Heading>
        {description && <p className="type-secondary mt-1">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
