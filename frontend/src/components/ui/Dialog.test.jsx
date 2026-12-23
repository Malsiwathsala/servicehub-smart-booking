import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dialog from './Dialog'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('wraps Tab and Shift+Tab at the modal boundaries', () => {
  const showModal = HTMLDialogElement.prototype.showModal
  const close = HTMLDialogElement.prototype.close
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  try {
    render(<Dialog open title="Appointment details" onOpenChange={vi.fn()} footer={<button type="button">Done</button>} />)
    const first = screen.getByRole('button', { name: 'Close dialog' })
    const last = screen.getByRole('button', { name: 'Done' })
    vi.spyOn(first, 'getClientRects').mockReturnValue([{}])
    vi.spyOn(last, 'getClientRects').mockReturnValue([{}])
    first.focus()
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
  } finally {
    cleanup()
    HTMLDialogElement.prototype.showModal = showModal
    HTMLDialogElement.prototype.close = close
  }
})
