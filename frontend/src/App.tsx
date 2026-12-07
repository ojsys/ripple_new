import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import Home from '@/pages/Home'
import ProjectList from '@/pages/ProjectList'
import ProjectDetail from '@/pages/ProjectDetail'
import NotFound from '@/pages/NotFound'
import { AuthLayout } from '@/components/layout/AuthLayout'
/**
 * Route-level code splitting. Only the pages most visitors land on (home, listings, a project) ship
 * in the main bundle; everything else, and the rich-text editor, loads when first visited.
 */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })
const named = <M,>(load: () => Promise<M>, pick: (m: M) => React.ComponentType) => page(async () => ({ default: pick(await load()) }))
const passwordReset = () => import('@/pages/auth/PasswordReset')

import { RequireAuth } from '@/components/RequireAuth'
import { RequirePartner } from '@/pages/srt/RequirePartner'
import { RequireStaff } from '@/components/RequireStaff'
import { RouteError } from '@/components/RouteError'

// Keep in sync with spa_urlpatterns in ripple/urls.py and SPA_PATTERNS in components/ui/SmartLink.tsx.
const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <Home /> },
          { path: '/projects', element: <ProjectList key="project" type="project" /> },
          { path: '/ventures', element: <ProjectList key="venture" type="venture" /> },
          { path: '/projects/:slug', element: <ProjectDetail /> },
          { path: '/about', lazy: page(() => import('@/pages/About')) },
          { path: '/cms/about', lazy: page(() => import('@/pages/About')) },
          {
            element: <RequireAuth />,
            children: [
              { path: '/projects/:projectId/pledge', lazy: page(() => import('@/pages/backer/Checkout')) },
              { path: '/projects/:projectId/invest', lazy: page(() => import('@/pages/backer/Checkout')) },
              { path: '/my-donations', lazy: page(() => import('@/pages/backer/MyDonations')) },
              { path: '/my-investments', lazy: page(() => import('@/pages/backer/MyInvestments')) },
              { path: '/accounts/dashboard', lazy: page(() => import('@/pages/Dashboard')) },
              { path: '/accounts/profile', lazy: page(() => import('@/pages/account/Account')) },
              { path: '/accounts/edit-profile', lazy: page(() => import('@/pages/account/Account')) },
              { path: '/my-projects', lazy: page(() => import('@/pages/founder/MyListings')) },
              { path: '/projects/create', lazy: page(() => import('@/pages/founder/ListingForm')) },
              { path: '/projects/:projectId/edit', lazy: page(() => import('@/pages/founder/ListingForm')) },
              { path: '/projects/:projectId/add-update', lazy: page(() => import('@/pages/founder/PostUpdate')) },
              { path: '/my-ventures/pending-investments', lazy: page(() => import('@/pages/founder/PendingInvestments')) },
              { path: '/funding/withdrawals', lazy: page(() => import('@/pages/founder/Withdrawals')) },
              { path: '/funding/withdraw/:projectId', lazy: page(() => import('@/pages/founder/WithdrawalRequest')) },
              { path: '/funding/withdrawals/:reference', lazy: page(() => import('@/pages/founder/WithdrawalDetail')) },
              { path: '/lms/dashboard', lazy: page(() => import('@/pages/lms/LmsDashboard')) },
              { path: '/lms/module/:pk', lazy: page(() => import('@/pages/lms/LmsModule')) },
              { path: '/lms/lesson/:pk', lazy: page(() => import('@/pages/lms/LmsLesson')) },
              {
                element: <RequireStaff />,
                children: [
                  { path: '/core/superadmin', lazy: page(() => import('@/pages/staff/Analytics')) },
                  { path: '/core/superadmin/srt', lazy: page(() => import('@/pages/staff/SrtAnalytics')) },
                  { path: '/srt/staff/pending-purchases', lazy: page(() => import('@/pages/staff/TokenPurchases')) },
                  { path: '/funding/withdrawals/staff', lazy: page(() => import('@/pages/staff/FounderPayouts')) },
                ],
              },
              {
                element: <RequirePartner />,
                children: [
                  { path: '/srt', lazy: page(() => import('@/pages/srt/Overview')) },
                  { path: '/srt/dashboard', lazy: page(() => import('@/pages/srt/Overview')) },
                  { path: '/srt/buy-tokens', lazy: page(() => import('@/pages/srt/BuyTokens')) },
                  { path: '/srt/invest', lazy: page(() => import('@/pages/srt/Invest')) },
                  { path: '/srt/projects/:projectId/invest', lazy: page(() => import('@/pages/srt/InvestInVenture')) },
                  { path: '/srt/investments', lazy: page(() => import('@/pages/srt/Investments')) },
                  { path: '/srt/investments/:reference', lazy: page(() => import('@/pages/srt/InvestmentDetail')) },
                  { path: '/srt/investments/:reference/modify', lazy: page(() => import('@/pages/srt/InvestmentDetail')) },
                  { path: '/srt/transactions', lazy: page(() => import('@/pages/srt/Transactions')) },
                  { path: '/srt/profile', lazy: page(() => import('@/pages/srt/Profile')) },
                  { path: '/srt/withdraw', lazy: page(() => import('@/pages/srt/Withdraw')) },
                  { path: '/srt/withdrawals', lazy: page(() => import('@/pages/srt/Withdrawals')) },
                  { path: '/srt/withdrawal/:reference', lazy: page(() => import('@/pages/srt/WithdrawalDetail')) },
                ],
              },
            ],
          },
          { path: '/srt/become-partner', lazy: page(() => import('@/pages/srt/BecomePartner')) },
          { path: '/cms/contact', lazy: page(() => import('@/pages/content/Contact')) },
          { path: '/cms/team', lazy: page(() => import('@/pages/content/Team')) },
          { path: '/cms/testimonials', lazy: page(() => import('@/pages/content/TestimonialsPage')) },
          { path: '/cms/legal/:pageType', lazy: page(() => import('@/pages/content/Legal')) },
          ...['terms-of-service', 'investor-terms', 'privacy-policy', 'cookie-policy'].map((p) => (
            { path: `/cms/${p}`, lazy: page(() => import('@/pages/content/Legal')) }
          )),
          { path: '/incubator', lazy: page(() => import('@/pages/programs/Incubator')) },
          { path: '/incubator/apply', lazy: page(() => import('@/pages/programs/IncubatorApply')) },
          { path: '/incubator/thank-you', lazy: named(() => import('@/pages/programs/ThankYou'), (m) => () => <m.default kind="incubator" />) },
          { path: '/sponsorship', lazy: page(() => import('@/pages/programs/Sponsorship')) },
          { path: '/sponsorship/thank-you', lazy: named(() => import('@/pages/programs/ThankYou'), (m) => () => <m.default kind="sponsorship" />) },
          { path: '/lms', lazy: page(() => import('@/pages/lms/LmsHome')) },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
  {
    path: '/accounts',
    element: <AuthLayout />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { path: 'login', lazy: page(() => import('@/pages/auth/Login')) },
          { path: 'signup', lazy: page(() => import('@/pages/auth/Signup')) },
          { path: 'password_reset', lazy: named(passwordReset, (m) => m.PasswordResetRequest) },
          { path: 'password_reset/done', lazy: named(passwordReset, (m) => m.PasswordResetDone) },
          { path: 'reset/:uidb64/:token', lazy: named(passwordReset, (m) => m.PasswordResetConfirm) },
          { path: 'reset/done', lazy: named(passwordReset, (m) => m.PasswordResetComplete) },
          { path: 'registration-payment', lazy: page(() => import('@/pages/auth/RegistrationPayment')) },
          { path: 'complete-profile', lazy: page(() => import('@/pages/auth/CompleteProfile')) },
        ],
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
