import { ChevronDown } from 'lucide-react'
import FormField from './FormField'

export default function Select({
  id,
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  className = '',
  children,
  'aria-describedby': describedBy,
  ...props
}) {
  return (
    <FormField {...{ id, label, helperText, error, required, disabled, describedBy }}>
      {(field) => (
        <div className="relative">
          <select {...props} {...field} className={'ui-control appearance-none pr-10 ' + className}>
            {children}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        </div>
      )}
    </FormField>
  )
}
