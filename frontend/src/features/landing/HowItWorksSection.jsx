import { Search, CalendarClock, CalendarCheck } from 'lucide-react'
import { Card } from '@/components/ui'

const steps = [
  {
    title: 'Discover a service',
    description: 'Browse service categories and find the offering that suits your needs.',
    icon: Search,
  },
  {
    title: 'Choose a provider and time',
    description: 'Select a provider and an available appointment time that works for you.',
    icon: CalendarClock,
  },
  {
    title: 'Book your appointment',
    description: 'Submit a booking request for provider confirmation and manage your appointment.',
    icon: CalendarCheck,
  },
]

export default function HowItWorksSection() {
  return (
    <section aria-labelledby="how-heading" className="space-y-5">
      <div>
        <h2 id="how-heading" className="type-page">How Serviva works</h2>
        <p className="type-secondary mt-2">A straightforward way to arrange everyday services.</p>
      </div>
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map(({ title, description, icon: Icon }) => (
          <li key={title}>
            <Card className="h-full">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-panel bg-primary-light text-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <h3 className="type-card mt-4">{title}</h3>
              <p className="type-secondary mt-2">{description}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  )
}
