import FormField from './FormField'

export default function Input({
  id,
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  type = 'text',
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  className = '',
  'aria-describedby': describedBy,
  ...props
}) {
  return (
    <FormField {...{ id, label, helperText, error, required, disabled, describedBy }}>
      {(field) => (
        <div className="relative">
          {LeadingIcon && (
            <LeadingIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          )}
          <input
            {...props}
            {...field}
            type={type}
            className={[
              'ui-control',
              LeadingIcon ? 'pl-10' : '',
              TrailingIcon ? 'pr-10' : '',
              className,
            ].join(' ')}
          />
          {TrailingIcon && (
            <TrailingIcon aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          )}
        </div>
      )}
    </FormField>
  )
}
