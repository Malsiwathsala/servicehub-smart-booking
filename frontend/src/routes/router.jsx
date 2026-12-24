import { useEffect } from 'react'
import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, useMatches } from 'react-router'
import PublicLayout from '@/layouts/PublicLayout'
import DashboardLayout from '@/layouts/DashboardLayout'
import HomePage from '@/pages/HomePage'
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from '@/pages/SystemPages'
import { LoginPage, RegisterPage } from '@/features/auth/AuthPages'
import Spinner from '@/components/ui/Spinner'
import RequireRole from './RequireRole'

const customerLinks = [
  { to: 'dashboard', label: 'Overview' },
  { to: 'bookings', label: 'My appointments' },
  { to: 'assistant', label: 'AI Assistant' },
  { to: 'account', label: 'My account' },
  { to: 'reviews', label: 'My reviews' },
  { to: '/services', label: 'Browse services' },
]

const providerLinks = [
  { to: 'dashboard', label: 'Overview' },
  { to: 'profile', label: 'Business profile' },
  { to: 'services', label: 'My services' },
  { to: 'availability', label: 'Availability' },
  { to: 'bookings', label: 'Appointments' },
  { to: 'reviews', label: 'Customer feedback' },
  { to: '/', label: 'Public website', end: true },
]

const administratorLinks = [
  { to: 'dashboard', label: 'Overview' },
  { to: 'users', label: 'Users' },
  { to: 'providers', label: 'Providers' },
  { to: 'categories', label: 'Categories' },
  { to: 'services', label: 'Services' },
  { to: 'bookings', label: 'Appointments' },
  { to: 'analytics', label: 'Analytics' },
  { to: 'reviews', label: 'Review moderation' },
  { to: 'account', label: 'My account' },
]

const administratorDirectories = [
  ['users', 'Users'], ['providers', 'Providers'], ['services', 'Services'], ['bookings', 'Appointments'],
]

function adminDirectory(resource, detail = false) {
  return async () => {
    const { DirectoryPage, DirectoryDetail } = await import('@/features/admin/AdminDirectoryPages')
    const Page = detail ? DirectoryDetail : DirectoryPage
    return { Component: () => <Page resource={resource} /> }
  }
}

function PageTitleLayout() {
  const matches = useMatches()
  const title = matches.at(-1)?.handle?.title
  useEffect(() => {
    document.title = title ? `${title} | Serviva` : 'Serviva | Smart Service Booking'
  }, [title])
  return <Outlet />
}

export const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<PageTitleLayout />} hydrateFallbackElement={<main className="grid min-h-screen place-items-center"><Spinner label="Loading page" /></main>} errorElement={<RouteErrorPage />}>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="services" handle={{ title: 'Explore services' }} lazy={async () => ({ Component: (await import('@/features/services/ServiceDiscoveryPage')).default })} />
        <Route path="services/:serviceId" handle={{ title: 'Service details' }} lazy={async () => ({ Component: (await import('@/features/services/ServiceDetailsPage')).default })} />
        <Route path="providers/:providerId" handle={{ title: 'Provider profile' }} lazy={async () => ({ Component: (await import('@/features/services/ProviderDetailsPage')).default })} />
        <Route path="login" handle={{ title: 'Log in' }} element={<LoginPage />} />
        <Route path="register" handle={{ title: 'Create account' }} element={<RegisterPage />} />
        <Route path="403" handle={{ title: 'Access denied' }} element={<ForbiddenPage />} />
        <Route element={<RequireRole role="CUSTOMER" />}>
          <Route path="customer/booking/review" handle={{ title: 'Review appointment' }} lazy={async () => ({ Component: (await import('@/features/bookings/BookingReviewPage')).default })} />
          <Route path="customer/booking/result/:bookingId" handle={{ title: 'Appointment result' }} lazy={async () => ({ Component: (await import('@/features/bookings/BookingResultPage')).default })} />
        </Route>
        {import.meta.env.DEV && (
          <Route
            path="design-system"
            handle={{ title: 'Design system preview' }}
            hydrateFallbackElement={<Spinner label="Loading design system" />}
            lazy={async () => ({ Component: (await import('@/pages/dev/DesignSystemPage')).default })}
          />
        )}
        <Route path="*" handle={{ title: 'Page not found' }} element={<NotFoundPage />} />
      </Route>
      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route path="customer" element={<DashboardLayout title="Customer" links={customerLinks} preview={false} />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" handle={{ title: 'Customer dashboard' }} lazy={async () => ({ Component: (await import('@/features/customer/CustomerDashboardPage')).default })} />
          <Route path="bookings" handle={{ title: 'My appointments' }} lazy={async () => ({ Component: (await import('@/features/customer/CustomerAppointmentsPage')).default })} />
          <Route path="bookings/:bookingId" handle={{ title: 'Booking details' }} lazy={async () => ({ Component: (await import('@/features/customer/CustomerAppointmentDetails')).default })} />
          <Route path="assistant" handle={{ title: 'AI Assistant' }} lazy={async () => ({ Component: (await import('@/features/assistant/AssistantPage')).default })} />
          <Route path="account" handle={{ title: 'My account' }} lazy={async () => ({ Component: (await import('@/features/customer/CustomerAccountPage')).default })} />
          <Route path="reviews" handle={{ title: 'My reviews' }} lazy={async () => ({ Component: (await import('@/features/reviews/CustomerReviews')).CustomerReviews })} />
          <Route path="reviews/:reviewId" handle={{ title: 'Review details' }} lazy={async () => ({ Component: (await import('@/features/reviews/CustomerReviews')).CustomerReviewDetail })} />
        </Route>
      </Route>
      <Route element={<RequireRole role="PROVIDER" />}>
        <Route path="provider" element={<DashboardLayout title="Provider" links={providerLinks} preview={false} />}>
          <Route lazy={async () => ({ Component: (await import('@/features/provider/ProviderWorkspace')).default })}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" handle={{ title: 'Provider overview' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderDashboardPage')).default })} />
            <Route path="profile" handle={{ title: 'Business profile' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderProfilePage')).default })} />
            <Route path="services" handle={{ title: 'My services' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderServicesPage')).default })} />
            <Route path="services/new" handle={{ title: 'Add service' }} lazy={async () => {
              const { ProviderServicePage } = await import('@/features/provider/ProviderServicesPage')
              return { Component: () => <ProviderServicePage create /> }
            }} />
            <Route path="services/:serviceId" handle={{ title: 'Service details' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderServicesPage')).ProviderServicePage })} />
            <Route path="availability" handle={{ title: 'Availability' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderAvailabilityPage')).default })} />
            <Route path="reviews" handle={{ title: 'Customer feedback' }} lazy={async () => ({ Component: (await import('@/features/reviews/ReviewWorkspaces')).ProviderReviews })} />
            <Route path="bookings" handle={{ title: 'Provider appointments' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderAppointmentsPage')).default })} />
            <Route path="bookings/:bookingId" handle={{ title: 'Appointment details' }} lazy={async () => ({ Component: (await import('@/features/provider/ProviderAppointmentsPage')).ProviderAppointmentPage })} />
          </Route>
        </Route>
      </Route>
      <Route element={<RequireRole role="ADMIN" />}>
        <Route path="admin" element={<DashboardLayout title="Administrator" links={administratorLinks} preview={false} />}>
          <Route lazy={async () => ({ Component: (await import('@/features/admin/AdminWorkspace')).default })}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" handle={{ title: 'Administrator overview' }} lazy={async () => ({ Component: (await import('@/features/admin/AdminReportingPages')).AdminDashboardPage })} />
            <Route path="analytics" handle={{ title: 'Platform analytics' }} lazy={async () => ({ Component: (await import('@/features/admin/AdminReportingPages')).AdminAnalyticsPage })} />
            <Route path="reviews" handle={{ title: 'Review moderation' }} lazy={async () => ({ Component: (await import('@/features/reviews/ReviewWorkspaces')).AdminReviews })} />
            <Route path="reviews/:reviewId" handle={{ title: 'Review moderation details' }} lazy={async () => ({ Component: (await import('@/features/reviews/ReviewWorkspaces')).AdminReviewDetail })} />
            <Route path="account" handle={{ title: 'My account' }} lazy={async () => ({ Component: (await import('@/features/admin/AdminReportingPages')).AdminAccountPage })} />
            <Route path="categories" handle={{ title: 'Categories' }} lazy={async () => ({ Component: (await import('@/features/admin/AdminCategoriesPage')).default })} />
            {administratorDirectories.map(([resource, title]) => (
              <Route key={resource} path={resource}>
                <Route index handle={{ title }} lazy={adminDirectory(resource)} />
                <Route path=":id" handle={{ title: `${title} details` }} lazy={adminDirectory(resource, true)} />
              </Route>
            ))}
          </Route>
        </Route>
      </Route>
    </Route>,
  ),
)
