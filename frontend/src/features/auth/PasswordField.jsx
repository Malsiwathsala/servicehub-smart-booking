import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button, FormField } from '@/components/ui'

export default function PasswordField({ label, error, helperText, disabled, ...props }) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <FormField label={label} error={error} helperText={helperText} required disabled={disabled}>
      {field => (
        <div className="relative">
          <input {...props} {...field} type={visible ? 'text' : 'password'} className="ui-control pr-14" />
          <Button
            variant="ghost"
            className="absolute inset-y-0 right-0 min-w-11 px-2"
            aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            aria-pressed={visible}
            disabled={disabled}
            onClick={() => setVisible(previous => !previous)}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </FormField>
  )
}
