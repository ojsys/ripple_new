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
        ],
      },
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
