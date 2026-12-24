import { useEffect } from 'react'
import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, useMatches } from 'react-router'
import PublicLayout from '@/layouts/PublicLayout'
import DashboardLayout from '@/layouts/DashboardLayout'
import HomePage from '@/pages/HomePage'
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from '@/pages/SystemPages'
import { LoginPage, RegisterPage } from '@/features/auth/AuthPages'
import {
  ProviderBookingsPage,
  AdminBookingsPage,
} from '@/features/bookings/BookingPages'
import {
  ProviderDashboardPage,
  ProviderProfilePage,
  ProviderServicesPage,
  ProviderAvailabilityPage,
} from '@/features/provider/ProviderPages'
import { AdminDashboardPage, AdminCategoriesPage } from '@/features/admin/AdminPages'
import Spinner from '@/components/ui/Spinner'
import RequireRole from './RequireRole'

const customerLinks = [
  { to: 'dashboard', label: 'Overview' },
  { to: 'bookings', label: 'My appointments' },
  { to: 'account', label: 'My account' },
  { to: '/services', label: 'Browse services' },
]

const providerLinks = [
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'profile', label: 'Profile' },
  { to: 'services', label: 'Services' },
  { to: 'availability', label: 'Availability' },
  { to: 'bookings', label: 'Bookings' },
]

const administratorLinks = [
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'categories', label: 'Categories' },
  { to: 'bookings', label: 'Bookings' },
]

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
          <Route path="account" handle={{ title: 'My account' }} lazy={async () => ({ Component: (await import('@/features/customer/CustomerAccountPage')).default })} />
        </Route>
      </Route>
      <Route element={<RequireRole role="PROVIDER" />}>
        <Route path="provider" element={<DashboardLayout title="Provider" links={providerLinks} />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" handle={{ title: 'Dashboard' }} element={<ProviderDashboardPage />} />
          <Route path="profile" handle={{ title: 'Profile' }} element={<ProviderProfilePage />} />
          <Route path="services" handle={{ title: 'Provider services' }} element={<ProviderServicesPage />} />
          <Route path="availability" handle={{ title: 'Availability' }} element={<ProviderAvailabilityPage />} />
          <Route path="bookings" handle={{ title: 'Bookings' }} element={<ProviderBookingsPage />} />
        </Route>
      </Route>
      <Route element={<RequireRole role="ADMIN" />}>
        <Route
          path="admin"
          element={<DashboardLayout title="Administrator" links={administratorLinks} />}
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" handle={{ title: 'Dashboard' }} element={<AdminDashboardPage />} />
          <Route path="categories" handle={{ title: 'Categories' }} element={<AdminCategoriesPage />} />
          <Route path="bookings" handle={{ title: 'Bookings' }} element={<AdminBookingsPage />} />
        </Route>
      </Route>
    </Route>,
  ),
)
