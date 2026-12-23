import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from 'react-router'
import PublicLayout from '@/layouts/PublicLayout'
import DashboardLayout from '@/layouts/DashboardLayout'
import HomePage from '@/pages/HomePage'
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from '@/pages/SystemPages'
import { LoginPage, RegisterPage } from '@/features/auth/AuthPages'
import BookingReviewPage from '@/features/bookings/BookingReviewPage'
import BookingResultPage from '@/features/bookings/BookingResultPage'
import { ServicesPage, ServiceDetailsPage, ProviderDetailsPage } from '@/features/services/ServicePages'
import CustomerDashboardPage from '@/features/customer/CustomerDashboardPage'
import {
  CustomerBookingsPage,
  CustomerBookingDetailsPage,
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
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'bookings', label: 'Bookings' },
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

export const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<RouteErrorPage />}>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="services/:serviceId" element={<ServiceDetailsPage />} />
        <Route path="providers/:providerId" element={<ProviderDetailsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="403" element={<ForbiddenPage />} />
        <Route element={<RequireRole role="CUSTOMER" />}>
          <Route path="customer/booking/review" element={<BookingReviewPage />} />
          <Route path="customer/booking/result/:bookingId" element={<BookingResultPage />} />
        </Route>
        {import.meta.env.DEV && (
          <Route
            path="design-system"
            hydrateFallbackElement={<Spinner label="Loading design system" />}
            lazy={async () => ({ Component: (await import('@/pages/dev/DesignSystemPage')).default })}
          />
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route path="customer" element={<DashboardLayout title="Customer" links={customerLinks} />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<CustomerDashboardPage />} />
          <Route path="bookings" element={<CustomerBookingsPage />} />
          <Route path="bookings/:bookingId" element={<CustomerBookingDetailsPage />} />
        </Route>
      </Route>
      <Route element={<RequireRole role="PROVIDER" />}>
        <Route path="provider" element={<DashboardLayout title="Provider" links={providerLinks} />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<ProviderDashboardPage />} />
          <Route path="profile" element={<ProviderProfilePage />} />
          <Route path="services" element={<ProviderServicesPage />} />
          <Route path="availability" element={<ProviderAvailabilityPage />} />
          <Route path="bookings" element={<ProviderBookingsPage />} />
        </Route>
      </Route>
      <Route element={<RequireRole role="ADMIN" />}>
        <Route
          path="admin"
          element={<DashboardLayout title="Administrator" links={administratorLinks} />}
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="bookings" element={<AdminBookingsPage />} />
        </Route>
      </Route>
    </Route>,
  ),
)
