import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import Button from './Button'

export default function Dialog({ open, onOpenChange, title, description, children, footer }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()

    return () => {
      if (dialog.open) dialog.close()
    }
  }, [open])

  function requestClose(event) {
    event.preventDefault()
    onOpenChange(false)
  }

  function handleClose(event) {
    if (open && !event.currentTarget.open && event.currentTarget.isConnected) {
      onOpenChange(false)
    }
  }

  function keepFocusInDialog(event) {
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
      .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0)
    const first = controls[0]
    const last = controls.at(-1)
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={requestClose}
      onClose={handleClose}
      onKeyDown={keepFocusInDialog}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-dialog overflow-y-auto rounded-panel border border-line bg-surface p-0 text-foreground shadow-dialog"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-6">
        <div className="min-w-0">
          <h2 id={titleId} className="type-section">{title}</h2>
          {description && <p id={descriptionId} className="type-secondary mt-2">{description}</p>}
        </div>
        <Button
          variant="ghost"
          size="md"
          className="shrink-0 px-2"
          aria-label="Close dialog"
          onClick={() => onOpenChange(false)}
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </Button>
      </div>
      {children && <div className="p-5 sm:p-6">{children}</div>}
      {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line p-5 sm:p-6">{footer}</div>}
    </dialog>
  )
}
