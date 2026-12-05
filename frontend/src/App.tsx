import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import Home from '@/pages/Home'
import ProjectList from '@/pages/ProjectList'
import ProjectDetail from '@/pages/ProjectDetail'
import About from '@/pages/About'
import NotFound from '@/pages/NotFound'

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
      { path: '*', element: <NotFound /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
