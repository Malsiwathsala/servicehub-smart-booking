import axe from 'axe-core'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Input, Textarea, Button } from './index'
import BookingSummary from '@/features/bookings/BookingSummary'

afterEach(cleanup)

it('preserves semantic form labels, button names and appointment definition lists', async () => {
  const { container } = render(
    <>
      <form aria-label="Appointment request">
        <Input label="Email address" type="email" error="Enter an email address." />
        <Textarea label="Appointment address" required helperText="Required for home visits." />
        <Button type="submit">Request appointment</Button>
      </form>
      <BookingSummary
        selection={{ date: '2032-03-01', startsAt: '2032-03-01T09:00:00Z', endsAt: '2032-03-01T10:00:00Z', timeZone: 'UTC' }}
        snapshot={{ name: 'Home cleaning', providerName: 'Fixture provider', price: 50, currency: 'USD', durationMinutes: 60, deliveryMode: 'ON_SITE' }}
      />
    </>,
  )
  const result = await axe.run(container, {
    runOnly: ['label', 'button-name', 'definition-list', 'dlitem', 'aria-valid-attr-value', 'aria-prohibited-attr'],
  })
  expect(result.violations).toEqual([])
})
