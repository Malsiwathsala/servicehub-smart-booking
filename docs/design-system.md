# Serviva design system

Milestone 5.2 establishes the reusable visual and accessibility foundations for Serviva, the public brand of ServiceHub. The wordmark and tagline are Serviva and Better services. Easier life. The light theme uses a restrained emerald palette, simple surfaces and balanced spacing. Final public pages, navigation and dashboard features will be implemented in subsequent milestones.

Run the frontend development server and open http://localhost:5173/design-system to inspect the component showcase. The route and its lazy-loaded page are development-only; production builds use the application 404 route for this URL.

## Color tokens

CSS variables in frontend/src/index.css are mapped to semantic Tailwind utilities by frontend/tailwind.config.js. Use the semantic token names in component styles so the palette can be updated centrally.

| Token | Value | Usage |
| --- | --- | --- |
| primary | #047857 | Primary actions, links and brand |
| primary-hover | #065F46 | Primary hover |
| secondary | #064E3B | Secondary filled actions |
| primary-light | #ECFDF5 | Selected navigation and subtle emphasis |
| canvas | #F8FAFC | Page background |
| surface | #FFFFFF | Cards, controls and dialogs |
| foreground | #0F172A | Main text |
| muted | #475569 | Supporting text and placeholders |
| line | #E2E8F0 | Decorative borders and dividers |
| control-border | #64748B | Higher-contrast control boundaries |
| neutral-light | #F1F5F9 | Neutral badges and disabled surfaces |
| success / success-light | #15803D / #F0FDF4 | Successful outcomes |
| warning / warning-light | #B45309 / #FFFBEB | Warnings |
| error / error-light | #B91C1C / #FEF2F2 | Errors and destructive feedback |
| error-hover | #991B1B | Destructive hover |
| info / info-light | #1D4ED8 / #EFF6FF | Information |
| focus | #047857 | Keyboard focus outline |
| overlay | rgba(15, 23, 42, 0.45) | Native dialog backdrop |

The decorative line color is intended for separators between surfaces. Use control-border for interactive outlines and focus for focus indicators. Foreground/white contrast is approximately 17.85:1, white/primary 5.48:1, muted/white 7.58:1, and control-border/white 4.76:1. Semantic status text pairs meet the 4.5:1 normal text threshold in their respective tinted backgrounds.

## Typography

Inter Variable is bundled locally from Fontsource, with system-ui, Segoe UI and sans-serif fallbacks. Use these classes on semantic HTML elements (heading levels are determined by document structure).

| Class | Style |
| --- | --- |
| type-display | 36px mobile / 48px small screens and above, bold, tight |
| type-page | 24px mobile / 30px small screens and above, semibold |
| type-section | 20px, semibold |
| type-card | 16px, semibold |
| type-body | 16px, 28px line height |
| type-secondary | 14px, 24px line height, muted |
| type-label | 14px, 20px line height, semibold |
| type-caption | 12px, 20px line height, muted |

## Layout and interaction tokens

Use Tailwind's existing 4px spacing scale. Common gaps are 8px for related items, 12px for actions, 16px for groups, 20–24px for panels, 32px for layout sections and 48px for showcase section spacing.

| Token | Value |
| --- | --- |
| content container | 72rem maximum width |
| reading container | 42rem maximum width |
| dialog | 32rem maximum width, fitting viewport gutters |
| page gutters | 20px mobile, 32px at sm and above |
| control radius | 6px |
| panel radius | 8px |
| border | 1px semantic line or control-border |
| subtle shadow | 0 1px 2px, 6% slate opacity |
| dialog shadow | 0 12px 30px, 16% slate opacity |
| focus | 2px outline, 2px offset |
| transition | 150ms |
| layers | dropdown 20, sticky 30, toast 50; dialog uses the browser top layer |

Use the standard Tailwind breakpoints (sm 640px, md 768px, lg 1024px, xl 1280px, 2xl 1536px). Build mobile-first with wrapping flex layouts and responsive grids. Default controls use at least 44px height; compact buttons use 36px. Checkbox and radio labels provide a 44px row target. Respect reduced-motion preferences; animation and transition utilities are suppressed when reduced motion is requested.

## Component usage

Import reusable components from `@/components/ui`. Icons can be imported directly from Lucide React. Supply accessible labels for icon-only buttons and use visible status wording.

### Actions and forms

```jsx
import { Plus } from 'lucide-react'
import { Button, Input, Textarea, Select, Checkbox, RadioGroup, FormField } from '@/components/ui'

<Button variant="primary" size="md" leadingIcon={Plus}>Add item</Button>
<Button variant="outline" disabled>Unavailable</Button>
<Button loading>Saving</Button>

<Input label="Name" name="name" required helperText="Enter a display name" />
<Input type="email" label="Email address" error="Enter a valid email address." />
<Textarea label="Description" name="description" />
<Select label="Category" name="category" required>
  <option value="">Choose a category</option>
  <option value="cleaning">Home cleaning</option>
</Select>
<Checkbox label="I agree" name="agreement" required />
<RadioGroup
  label="Delivery mode"
  name="delivery"
  defaultValue="online"
  options={[
    { value: 'online', label: 'Online' },
    { value: 'onsite', label: 'On site' },
  ]}
/>
<FormField label="Custom reference" helperText="Optional reference">
  {(field) => <input {...field} className="ui-control" />}
</FormField>
```

Button variants: primary, secondary, outline, ghost and destructive. Sizes: sm, md and lg. Use type="submit" for a submit action; the default is type="button". Loading and disabled states prevent interaction. Optional leadingIcon and trailingIcon accept icon components. An icon-only button requires aria-label.

Input accepts native input types including text, email, password, number and search, and optional decorative leading/trailing icons. Input, Textarea, Select and Checkbox accept native control props, id, label, required, disabled, helperText and error. RadioGroup accepts options (value, label and optional disabled), name, value or defaultValue and onChange. FormField supplies id, required, disabled, aria-describedby and aria-invalid through its render function. Use those attributes on custom controls.

### Cards, status and feedback

```jsx
import { Card, Badge, Alert, Spinner, Skeleton, EmptyState, ErrorState, Button } from '@/components/ui'

<Card header={<h2 className="type-card">Appointment</h2>} footer={<Badge variant="success">Confirmed</Badge>}>
  Appointment information
</Card>
<Alert variant="warning" title="Check details">Review before continuing.</Alert>
<Spinner label="Loading appointments" />
<div aria-busy="true" aria-label="Loading appointments">
  <Skeleton className="w-3/4" />
  <Skeleton className="w-1/2" />
</div>
<EmptyState title="No appointments" description="Appointments will appear here." />
<ErrorState title="Unable to load" action={<Button onClick={retry}>Retry</Button>} />
```

Card accepts optional header, children and footer content. Badge variants are neutral, success, warning, error and info; text communicates status with distinct icons for semantic variants. Alert accepts success, warning, error or info and an optional title and children. Spinner has small, medium and large sizes; its decorative option is for contexts where nearby text already identifies loading. Skeleton is decorative; expose loading state on the surrounding content. EmptyState and ErrorState accept descriptive text and an optional action.

### Dialog and layout

```jsx
import { useState } from 'react'
import { Button, Container, Dialog, Divider, SectionHeading } from '@/components/ui'

function Example() {
  const [open, setOpen] = useState(false)

  return (
    <Container>
      <SectionHeading title="Appointments" description="Manage your schedule." />
      <Divider className="my-4" />
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Appointment details"
        description="Review the selected appointment."
        footer={<Button onClick={() => setOpen(false)}>Done</Button>}
      >
        Appointment information
      </Dialog>
    </Container>
  )
}
```

Keep the controlled Dialog mounted while toggling open. The native dialog top layer makes the background inert, manages keyboard focus and restores focus when closed. Tab and Shift+Tab wrap between the first and last visible enabled modal controls. Escape and the accessible close button request open=false. Container accepts content (default) or reading size and an optional semantic element via as. SectionHeading accepts title, description and optional action; choose the heading element using as when appropriate. Divider renders a semantic horizontal rule.

## Accessibility and verification

Use semantic HTML headings, native form controls, visible focus indicators, text labels, explicit status descriptions and sufficient contrast. Decorative icons are hidden from assistive technology. Associate every form label with its control and describe validation errors using the generated IDs. When adding a form, perform actual validation and meaningful error announcement; the showcase demonstrates the reusable control states only.

Follow [WCAG 2.2](https://www.w3.org/TR/WCAG22/), including normal text contrast, component contrast, visible focus and target size requirements. Test keyboard navigation, native dialog focus restoration, accessible names, reduced-motion styling and reflow at mobile, tablet and desktop sizes. Automated/browser checks support verification but do not establish complete WCAG compliance; full assistive-technology testing remains necessary as real screens are implemented.

Run npm ci and npm run build from frontend. Check the development showcase, verify existing routes and confirm that /design-system resolves to the 404 page under npm run preview. The frontend uses no third-party runtime font requests.

Phase 5.11 adds skip-to-main navigation, narrower mobile padding, long-text wrapping and semantic definition-list groups. Important controls retain native keyboard and focus behavior. Run npm test for axe-core semantic regressions and consult [the rendered-page quality audit](frontend-quality-and-accessibility.md) for contrast, responsive and browser coverage.
