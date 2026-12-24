import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import SkipLink from './SkipLink'

afterEach(cleanup)

it('moves keyboard focus to the main landmark without changing the route', () => {
  render(<><SkipLink /><main id="main-content" tabIndex={-1}>Page content</main></>)
  const main = screen.getByRole('main')
  main.scrollIntoView = vi.fn()
  const link = screen.getByRole('link', { name: 'Skip to main content' })
  expect(link.getAttribute('tabindex')).toBe('0')
  link.focus()
  fireEvent.click(link)
  expect(document.activeElement).toBe(main)
  expect(main.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
  expect(location.hash).toBe('')
})
