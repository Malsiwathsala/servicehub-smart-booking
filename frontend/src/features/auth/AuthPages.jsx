import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { BriefcaseBusiness, UserRound } from 'lucide-react'
import { Alert, Button, Input, RadioGroup } from '@/components/ui'
import { useAuth } from './AuthContext'
import AuthLayout from './AuthLayout'
import PasswordField from './PasswordField'
import { authFeedback, postAuthDestination, registrationRole, validateAuth } from './authForm'

const roleOptions = [
  { value: 'CUSTOMER', label: <><UserRound className="mb-1 h-5 w-5 text-primary" aria-hidden="true" /><strong>Customer</strong><span className="block text-xs text-muted">Discover services and book appointments.</span></> },
  { value: 'PROVIDER', label: <><BriefcaseBusiness className="mb-1 h-5 w-5 text-primary" aria-hidden="true" /><strong>Service Provider</strong><span className="block text-xs text-muted">Publish services and manage appointments.</span></> },
]

function AuthForm({ registration, preferredRole }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const formRef = useRef(null)
  const mounted = useRef(false)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [values, setValues] = useState({
    displayName: '', email: '', password: '', confirmPassword: '', role: preferredRole || 'CUSTOMER',
  })
  const [fields, setFields] = useState({})
  const [message, setMessage] = useState('')
  const [retryUntil, setRetryUntil] = useState(0)
  const [focusAttempt, setFocusAttempt] = useState(0)
  const blocked = retryUntil > 0
  const disabled = busy || auth.status === 'initializing' || auth.isLoggingOut

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (focusAttempt) {
      const target = formRef.current?.querySelector('input[aria-invalid="true"]')
      target?.focus()
    }
  }, [focusAttempt])

  useEffect(() => {
    if (!retryUntil) return
    const timer = setTimeout(() => setRetryUntil(0), Math.min(2147483647, Math.max(0, retryUntil - Date.now())))
    return () => clearTimeout(timer)
  }, [retryUntil])

  function change(event) {
    const { name, value } = event.target
    setValues(previous => ({ ...previous, [name]: value }))
    setFields(previous => ({ ...previous, [name]: undefined, ...(name === 'password' ? { confirmPassword: undefined } : {}) }))
  }

  function showError(errors, text) {
    setFields(errors)
    setMessage(text)
    setFocusAttempt(previous => previous + 1)
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || disabled || blocked) return
    const errors = validateAuth(values, registration)
    if (Object.keys(errors).length) {
      showError(errors, 'Please review the highlighted fields.')
      return
    }
    submitting.current = true
    setBusy(true)
    setFields({})
    setMessage('')
    try {
      const { email, password, displayName, role } = values
      if (registration) {
        await auth.register({ email, password, displayName, role })
        if (mounted.current) navigate('/login', { replace: true, state: { registered: true, returnTo: location.state?.returnTo } })
      } else {
        await auth.login({ email, password })
        // The verified context state below performs the role-aware redirect.
      }
    } catch (error) {
      if (mounted.current) {
        const feedback = authFeedback(error, registration)
        showError(feedback.fields, feedback.message)
        if (error.status === 429 && error.retryAfter > 0) setRetryUntil(Date.now() + error.retryAfter * 1000)
      }
    } finally {
      submitting.current = false
      if (mounted.current) setBusy(false)
    }
  }

  if (auth.status === 'authenticated') return <Navigate to={postAuthDestination(auth.role, location.state?.returnTo)} replace />

  const common = { onChange: change, disabled, required: true }
  return (
    <>
      {!registration && location.state?.registered === true && <Alert variant="success" className="mb-5">Your account has been created. Log in to get started.</Alert>}
      {auth.status === 'error' && <Alert variant="warning" className="mb-5">Your previous session could not be restored. You can log in again.</Alert>}
      {auth.status === 'initializing' && <span role="status" className="sr-only">Checking your session</span>}
      <form ref={formRef} noValidate onSubmit={submit} className="space-y-4" aria-busy={busy || auth.status === 'initializing' || undefined}>
        {message && <Alert variant="error">{message}</Alert>}
        {registration && (
          <>
            <RadioGroup name="role" label="Account type" options={roleOptions} value={values.role} error={fields.role} {...common} className="[&>label]:rounded-control [&>label]:border [&>label]:border-control-border [&>label]:px-3 [&>label:has(:checked)]:border-primary [&>label:has(:checked)]:bg-primary-light" />
            <Input name="displayName" label="Display name" autoComplete="name" value={values.displayName} error={fields.displayName} {...common} />
          </>
        )}
        <Input name="email" label="Email address" type="email" autoComplete={registration ? 'email' : 'username'} value={values.email} error={fields.email} {...common} />
        <PasswordField name="password" label="Password" autoComplete={registration ? 'new-password' : 'current-password'} value={values.password} error={fields.password} helperText={registration ? 'At least 12 characters, up to 72 UTF-8 bytes.' : undefined} {...common} />
        {registration && <PasswordField name="confirmPassword" label="Confirm password" autoComplete="new-password" value={values.confirmPassword} error={fields.confirmPassword} {...common} />}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={disabled || blocked}>
          {busy ? (registration ? 'Creating account…' : 'Logging in…') : (registration ? 'Create account' : 'Log in')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {registration ? 'Already have an account? ' : 'New to Serviva? '}
        <Link to={registration ? '/login' : '/register'} state={{ returnTo: location.state?.returnTo }} className="font-semibold text-primary underline-offset-4 hover:underline">
          {registration ? 'Log in' : 'Create an account'}
        </Link>
      </p>
    </>
  )
}

export function LoginPage() {
  return (
    <AuthLayout title="Welcome back" description="Log in to manage your services and appointments.">
      <AuthForm registration={false} />
    </AuthLayout>
  )
}

export function RegisterPage() {
  const [search] = useSearchParams()
  const role = registrationRole(search.get('role'))
  return (
    <AuthLayout title="Create your account" description="Join Serviva and make everyday services easier.">
      <AuthForm key={role} registration preferredRole={role} />
    </AuthLayout>
  )
}
