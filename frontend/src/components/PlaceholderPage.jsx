import Card from '@/components/ui/Card'

export default function PlaceholderPage({ title, description, children }) {
  return (
    <Card className="max-w-reading">
      <h1 className="type-page">{title}</h1>
      <p className="type-secondary mt-3">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </Card>
  )
}
