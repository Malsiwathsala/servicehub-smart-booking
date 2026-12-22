import FormField from './FormField'

export default function Checkbox({
  id,
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  className = '',
  'aria-describedby': describedBy,
  ...props
}) {
  return (
    <FormField {...{ id, helperText, error, required, disabled, describedBy }}>
      {(field) => (
        <label
          htmlFor={field.id}
          className={['flex min-h-11 items-start gap-3 py-2.5', disabled ? 'cursor-not-allowed text-muted' : 'cursor-pointer', className].join(' ')}
        >
          <input {...props} {...field} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
          <span className="text-sm leading-6">
            {label}
            {required && <span aria-hidden="true" className="ml-1 text-error">*</span>}
          </span>
        </label>
      )}
    </FormField>
  )
}
