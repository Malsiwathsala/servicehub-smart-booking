import FormField from './FormField'

export default function Textarea({
  id,
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  rows = 3,
  className = '',
  'aria-describedby': describedBy,
  ...props
}) {
  return (
    <FormField {...{ id, label, helperText, error, required, disabled, describedBy }}>
      {(field) => (
        <textarea {...props} {...field} rows={rows} className={'ui-control resize-y ' + className} />
      )}
    </FormField>
  )
}
