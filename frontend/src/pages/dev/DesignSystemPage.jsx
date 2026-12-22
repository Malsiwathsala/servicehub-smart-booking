import { useState } from 'react'
import { ArrowRight, CalendarDays, Plus, Search, Settings, ShieldCheck } from 'lucide-react'
import BrandLink from '@/components/BrandLink'
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  Divider,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  RadioGroup,
  SectionHeading,
  Select,
  Skeleton,
  Spinner,
  Textarea,
} from '@/components/ui'

const colors = [
  ['Primary', 'bg-primary', '#047857'],
  ['Primary hover', 'bg-primary-hover', '#065F46'],
  ['Secondary', 'bg-secondary', '#064E3B'],
  ['Primary light', 'bg-primary-light', '#ECFDF5'],
  ['Background', 'bg-canvas', '#F8FAFC'],
  ['Surface', 'bg-surface', '#FFFFFF'],
  ['Primary text', 'bg-foreground', '#0F172A'],
  ['Secondary text', 'bg-muted', '#475569'],
  ['Border', 'bg-line', '#E2E8F0'],
  ['Control border', 'bg-control-border', '#64748B'],
  ['Success', 'bg-success', '#15803D'],
  ['Warning', 'bg-warning', '#B45309'],
  ['Error', 'bg-error', '#B91C1C'],
  ['Information', 'bg-info', '#1D4ED8'],
]

function ColorPreview() {
  return (
    <section className="space-y-4" aria-labelledby="colors-title">
      <h2 id="colors-title" className="type-section">Color palette</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {colors.map(([name, color, hex]) => (
          <div key={name} className="min-w-0 overflow-hidden rounded-panel border border-line bg-surface">
            <div className={'h-12 border-b border-line ' + color} aria-hidden="true" />
            <div className="p-3">
              <p className="type-label">{name}</p>
              <p className="type-caption font-mono">{hex}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function TypographyPreview() {
  return (
    <section className="space-y-4">
      <SectionHeading title="Typography" description="Inter Variable, served locally with system fallbacks." />
      <Card>
        <div className="space-y-5">
          <div><p className="type-caption mb-1">Display heading</p><p className="type-display">Better services. Easier life.</p></div>
          <Divider />
          <div><p className="type-caption mb-1">Page heading</p><p className="type-page">Discover services</p></div>
          <div><p className="type-caption mb-1">Section heading</p><p className="type-section">Your appointments</p></div>
          <div><p className="type-caption mb-1">Card title</p><p className="type-card">Service details</p></div>
          <div><p className="type-caption mb-1">Body</p><p className="type-body">Book a service at a time that works for you.</p></div>
          <p className="type-secondary">Secondary text for supporting information.</p>
          <p className="type-label">Form field label</p>
          <p className="type-caption">Caption and helper text</p>
        </div>
      </Card>
    </section>
  )
}

function ButtonPreview() {
  const [presses, setPresses] = useState(0)
  const recordPress = () => setPresses((count) => count + 1)

  return (
    <section className="space-y-4">
      <SectionHeading title="Buttons" />
      <Card>
        <div className="space-y-5">
          <div className="flex flex-wrap gap-3">
            <Button onClick={recordPress} leadingIcon={Plus}>Primary</Button>
            <Button onClick={recordPress} variant="secondary">Secondary</Button>
            <Button onClick={recordPress} variant="outline">Outline</Button>
            <Button onClick={recordPress} variant="ghost">Ghost</Button>
            <Button onClick={recordPress} variant="destructive">Destructive</Button>
          </div>
          <Divider />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={recordPress} size="sm" variant="outline">Small</Button>
            <Button onClick={recordPress} size="md">Medium</Button>
            <Button onClick={recordPress} size="lg" trailingIcon={ArrowRight}>Large</Button>
            <Button onClick={recordPress} disabled>Disabled</Button>
            <Button onClick={recordPress} loading>Loading</Button>
            <Button onClick={recordPress} variant="outline" aria-label="Example settings">
              <Settings aria-hidden="true" className="h-5 w-5" />
            </Button>
          </div>
          <p aria-live="polite" className="type-caption">Example button presses: {presses}</p>
        </div>
      </Card>
    </section>
  )
}

function FormPreview() {
  const [name, setName] = useState('')
  const [validation, setValidation] = useState(null)
  const [checked, setChecked] = useState(false)
  const [mode, setMode] = useState('onsite')

  function validate(event) {
    event.preventDefault()
    setValidation(name.trim() ? 'success' : 'error')
  }

  return (
    <section className="space-y-4">
      <SectionHeading title="Form controls" />
      <Card>
        <form noValidate onSubmit={validate} className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Input
              label="Display name"
              placeholder="Enter a name"
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setValidation(null)
              }}
              helperText="Required example field."
              error={validation === 'error' ? 'Enter a display name.' : undefined}
            />
            <Input type="email" label="Example email" defaultValue="invalid-email" error="Enter a valid email address." />
            <Input type="password" label="Password input example" placeholder="Enter an example value" />
            <Input type="number" label="Duration in minutes" min={1} defaultValue={30} />
            <Input type="search" label="Search example" placeholder="Search services" leadingIcon={Search} />
            <Input label="Disabled input" defaultValue="Unavailable" disabled />
            <Textarea label="Description" placeholder="Add a short description" helperText="Optional details." />
            <Select label="Service category" defaultValue="" required>
              <option value="">Choose a category</option>
              <option value="cleaning">Home cleaning</option>
              <option value="consultations">Consultations</option>
            </Select>
            <FormField label="Reference" helperText="Composed using FormField.">
              {(field) => <input {...field} className="ui-control" placeholder="Reference code" />}
            </FormField>
            <div>
              <Checkbox label="Accept example terms" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
              <Checkbox label="Disabled option" disabled defaultChecked />
            </div>
            <RadioGroup
              label="Delivery mode"
              name="preview-delivery-mode"
              value={mode}
              onChange={(event) => setMode(event.target.value)}
              required
              options={[
                { value: 'onsite', label: 'On site' },
                { value: 'online', label: 'Online' },
                { value: 'provider', label: 'At provider location', disabled: true },
              ]}
            />
          </div>
          <Button type="submit">Validate example</Button>
          {validation === 'success' && <Alert variant="success" title="Example validated">The required field is valid.</Alert>}
        </form>
      </Card>
    </section>
  )
}

function FeedbackPreview() {
  const [retried, setRetried] = useState(false)

  return (
    <>
      <section className="space-y-4">
        <SectionHeading title="Cards and badges" />
        <Card
          header={<h3 className="type-card">Appointment example</h3>}
          footer={<div className="flex flex-wrap gap-2"><Badge variant="neutral">Draft</Badge><Badge variant="success">Confirmed</Badge><Badge variant="warning">Pending</Badge><Badge variant="error">Cancelled</Badge><Badge variant="info">Information</Badge></div>}
        >
          <div className="flex items-center gap-3">
            <span className="rounded-control bg-primary-light p-3 text-primary"><CalendarDays aria-hidden="true" className="h-6 w-6" /></span>
            <div><h4 className="type-card">Home cleaning</h4><p className="type-secondary">Example card content</p></div>
          </div>
        </Card>
      </section>
      <section className="space-y-4">
        <SectionHeading title="Alerts" />
        <div className="grid gap-3 md:grid-cols-2">
          <Alert variant="success" title="Success">Changes were saved.</Alert>
          <Alert variant="warning" title="Warning">Review the information before continuing.</Alert>
          <Alert variant="error" title="Error">The requested action could not be completed.</Alert>
          <Alert variant="info" title="Information">This is an informational message.</Alert>
        </div>
      </section>
      <section className="space-y-4">
        <SectionHeading title="Loading and feedback states" />
        <div className="grid gap-4 md:grid-cols-2">
          <Card header={<h3 className="type-card">Loading</h3>}>
            <div className="flex items-center gap-4 text-primary">
              <Spinner size="sm" label="Small loading example" />
              <Spinner size="md" label="Medium loading example" />
              <Spinner size="lg" label="Large loading example" />
            </div>
          </Card>
          <Card header={<h3 className="type-card">Skeleton</h3>}>
            <div aria-busy="true" aria-label="Loading sample content" className="space-y-3">
              <Skeleton className="h-12 w-12 rounded-panel" />
              <Skeleton className="w-3/4" />
              <Skeleton className="w-1/2" />
            </div>
          </Card>
          <EmptyState title="No appointments" description="Appointments will appear here when available." />
          <ErrorState title="Unable to load appointments" description={retried ? 'Retry example completed.' : 'Try again to demonstrate the recovery action.'} action={<Button variant="outline" onClick={() => setRetried(true)}>Retry</Button>} />
        </div>
      </section>
    </>
  )
}

function DialogPreview() {
  const [open, setOpen] = useState(false)

  return (
    <section className="space-y-4">
      <SectionHeading title="Modal dialog" />
      <Card>
        <Button onClick={() => setOpen(true)}>Open example dialog</Button>
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="Example dialog"
          description="A reusable modal with native keyboard and focus behavior."
          footer={
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </>
          }
        >
          <div className="flex items-start gap-3">
            <ShieldCheck aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-primary" />
            <p className="type-secondary">Use Escape, the close button or a footer action to return to the preview.</p>
          </div>
        </Dialog>
      </Card>
    </section>
  )
}

export default function DesignSystemPage() {
  return (
    <div className="space-y-12">
      <header className="space-y-3">
        <p className="type-caption font-semibold text-primary">Development only</p>
        <h1 className="type-page">Serviva design system</h1>
        <BrandLink showTagline />
      </header>
      <ColorPreview />
      <TypographyPreview />
      <ButtonPreview />
      <FormPreview />
      <FeedbackPreview />
      <DialogPreview />
    </div>
  )
}
