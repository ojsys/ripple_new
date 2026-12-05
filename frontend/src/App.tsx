import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import Home from '@/pages/Home'
import ProjectList from '@/pages/ProjectList'
import ProjectDetail from '@/pages/ProjectDetail'
import About from '@/pages/About'
import NotFound from '@/pages/NotFound'
import { AuthLayout } from '@/components/layout/AuthLayout'
import Login from '@/pages/auth/Login'
import Signup from '@/pages/auth/Signup'
import {
  PasswordResetComplete, PasswordResetConfirm, PasswordResetDone, PasswordResetRequest,
} from '@/pages/auth/PasswordReset'
import RegistrationPayment from '@/pages/auth/RegistrationPayment'
import CompleteProfile from '@/pages/auth/CompleteProfile'
/** Route-level code splitting: founder pages (and the rich-text editor) load on demand. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

import { RequireAuth } from '@/components/RequireAuth'
import Checkout from '@/pages/backer/Checkout'
import MyDonations from '@/pages/backer/MyDonations'
import MyInvestments from '@/pages/backer/MyInvestments'
import { RequirePartner } from '@/pages/srt/RequirePartner'
import { RequireStaff } from '@/components/RequireStaff'
import ThankYou from '@/pages/programs/ThankYou'

// Keep in sync with spa_urlpatterns in ripple/urls.py and SPA_PATTERNS in components/ui/SmartLink.tsx.
const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/projects', element: <ProjectList key="project" type="project" /> },
      { path: '/ventures', element: <ProjectList key="venture" type="venture" /> },
      { path: '/projects/:slug', element: <ProjectDetail /> },
      { path: '/about', element: <About /> },
      { path: '/cms/about', element: <About /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/projects/:projectId/pledge', element: <Checkout /> },
          { path: '/projects/:projectId/invest', element: <Checkout /> },
          { path: '/my-donations', element: <MyDonations /> },
          { path: '/my-investments', element: <MyInvestments /> },
          { path: '/accounts/dashboard', lazy: page(() => import('@/pages/Dashboard')) },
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
      { path: '/incubator/thank-you', element: <ThankYou kind="incubator" /> },
      { path: '/sponsorship', lazy: page(() => import('@/pages/programs/Sponsorship')) },
      { path: '/sponsorship/thank-you', element: <ThankYou kind="sponsorship" /> },
      { path: '/lms', lazy: page(() => import('@/pages/lms/LmsHome')) },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/accounts',
    element: <AuthLayout />,
    children: [
      { path: 'login', element: <Login /> },
      { path: 'signup', element: <Signup /> },
      { path: 'password_reset', element: <PasswordResetRequest /> },
      { path: 'password_reset/done', element: <PasswordResetDone /> },
      { path: 'reset/:uidb64/:token', element: <PasswordResetConfirm /> },
      { path: 'reset/done', element: <PasswordResetComplete /> },
      { path: 'registration-payment', element: <RegistrationPayment /> },
      { path: 'complete-profile', element: <CompleteProfile /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
