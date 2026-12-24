import { useId } from 'react'

export default function RadioGroup({
  id,
  name,
  label,
  options,
  value,
  defaultValue,
  onChange,
  required = false,
  disabled = false,
  helperText,
  error,
  className = '',
  'aria-describedby': describedBy,
}) {
  const generatedId = useId()
  const groupId = id || generatedId
  const helperId = helperText ? groupId + '-help' : undefined
  const errorId = error ? groupId + '-error' : undefined
  const descriptions = [describedBy, helperId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <fieldset disabled={disabled} aria-describedby={descriptions} aria-invalid={error ? true : undefined} className={'min-w-0 space-y-1.5 ' + className}>
      <legend className="type-label">
        {label}
        {required && <span aria-hidden="true" className="ml-1 text-error">*</span>}
      </legend>
      {options.map((option, index) => {
        const optionId = groupId + '-' + index
        const optionDisabled = disabled || option.disabled
        const selection = value === undefined
          ? { defaultChecked: defaultValue === option.value }
          : { checked: value === option.value }

        return (
          <label
            key={option.value}
            htmlFor={optionId}
            className={['flex min-h-11 items-center gap-3 py-2', optionDisabled ? 'cursor-not-allowed text-muted' : 'cursor-pointer'].join(' ')}
          >
            <input
              {...selection}
              id={optionId}
              name={name || groupId}
              type="radio"
              value={option.value}
              required={required}
              disabled={optionDisabled}
              aria-describedby={descriptions}
              aria-invalid={error ? true : undefined}
              onChange={onChange}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="text-sm leading-6">{option.label}</span>
          </label>
        )
      })}
      {helperText && <p id={helperId} className="type-caption">{helperText}</p>}
      {error && <p id={errorId} className="text-xs font-medium leading-5 text-error">{error}</p>}
    </fieldset>
  )
}
