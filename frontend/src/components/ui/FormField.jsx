import { useId } from 'react'

/** Supplies the control's ID and accessibility attributes through a render function. */
export default function FormField({
  id,
  label,
  required = false,
  disabled = false,
  helperText,
  error,
  className = '',
  children,
  describedBy,
}) {
  const generatedId = useId()
  const controlId = id || generatedId
  const helperId = helperText ? controlId + '-help' : undefined
  const errorId = error ? controlId + '-error' : undefined
  const descriptionIds = [describedBy, helperId, errorId].filter(Boolean).join(' ')

  return (
    <div className={['space-y-1.5', className].join(' ')}>
      {label && (
        <label htmlFor={controlId} className="type-label block">
          {label}
          {required && <span className="ml-1 text-error" aria-hidden="true">*</span>}
        </label>
      )}
      {children({
        id: controlId,
        required,
        disabled,
        'aria-describedby': descriptionIds || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {helperText && <p id={helperId} className="type-caption">{helperText}</p>}
      {error && <p id={errorId} className="text-xs font-medium leading-5 text-error">{error}</p>}
    </div>
  )
}
