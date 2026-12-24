import { safeReturnDestination } from '@/routes/RequireRole'

const workspaces = { CUSTOMER: 'customer', PROVIDER: 'provider', ADMIN: 'admin' }

export function postAuthDestination(role, requested) {
  const workspace = workspaces[role]
  const safe = safeReturnDestination(requested)
  if (workspace && safe?.split(/[?#]/)[0].split('/')[1] === workspace) return safe
  return workspace ? '/' + workspace + '/dashboard' : '/'
}

export function registrationRole(preference) {
  return preference === 'PROVIDER' ? 'PROVIDER' : 'CUSTOMER'
}

export function validateAuth(values, registration) {
  const errors = {}
  if (!values.email.trim()) errors.email = 'Enter your email address.'
  else if (values.email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(values.email)) errors.email = 'Enter a valid email address (up to 254 characters).'
  if (!values.password.trim()) errors.password = 'Enter your password.'
  else if (registration && values.password.length < 12) errors.password = 'Use at least 12 characters.'
  else if (values.password.length > 72 || new TextEncoder().encode(values.password).length > 72) errors.password = 'Use no more than 72 UTF-8 bytes.'
  if (registration) {
    if (!['CUSTOMER', 'PROVIDER'].includes(values.role)) errors.role = 'Choose an account type.'
    if (!values.displayName.trim()) errors.displayName = 'Enter your display name.'
    else if (values.displayName.length > 100) errors.displayName = 'Use no more than 100 characters.'
    if (!values.confirmPassword) errors.confirmPassword = 'Confirm your password.'
    else if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match.'
  }
  return errors
}

export function authFeedback(error, registration) {
  const fields = {}
  const allowed = registration ? ['displayName', 'email', 'password', 'role'] : ['email', 'password']
  for (const issue of error.errors || []) {
    if (allowed.includes(issue.field) && typeof issue.message === 'string') fields[issue.field] = issue.message
  }
  if (error.code === 'INVALID_PASSWORD') fields.password = 'Use no more than 72 UTF-8 bytes.'
  if (registration && (error.code === 'EMAIL_EXISTS' || error.status === 409)) {
    fields.email = 'An account with this email already exists.'
  }
  let message = 'Something went wrong. Please try again.'
  if (error.kind === 'network') message = 'Unable to connect. Check your connection and try again.'
  else if (error.kind === 'cancelled') message = 'Your session changed. Please try again.'
  else if (error.status === 401) message = registration ? 'Your session expired. Please try again.' : 'The credentials are invalid. Check your email and password.'
  else if (error.status === 403) message = 'Your security session could not be verified. Please try again.'
  else if (error.status === 429) message = error.retryAfter ? 'Too many attempts. Please wait before trying again.' : 'Too many attempts. Please try again in 15 minutes.'
  else if (error.status >= 500) message = 'The service is temporarily unavailable. Please try again later.'
  else if (Object.keys(fields).length) message = 'Please review the highlighted fields.'
  else if (error.status === 400) message = 'Please check your details and try again.'
  return { fields, message }
}
