import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuth } from './store'
import AdminLayout from './layouts/AdminLayout'
import Login from './pages/Login'
import ForceChangePassword from './pages/ForceChangePassword'
import Dashboard from './pages/Dashboard'
import BrandSettings from './pages/BrandSettings'
import Teams from './pages/Teams'
import Members from './pages/Members'
import Products from './pages/Products'
import Orders from './pages/Orders'
import Guides from './pages/Guides'
import PlatformOverview from './pages/PlatformOverview'
import Tenants from './pages/Tenants'
import HomeModulesPage from './pages/content/HomeModulesPage'
import SiteConfigPage from './pages/content/SiteConfigPage'
import TaxonomyPage from './pages/content/TaxonomyPage'
import ContentListPage from './pages/content/ContentListPage'
import ContentImagesPage from './pages/content/ContentImagesPage'
import ContentExportPage from './pages/content/ContentExportPage'
import ContentReleasesPage from './pages/content/ContentReleasesPage'
import RouteEditorPage from './pages/content/RouteEditorPage'

export default function App() {
  const { session, ready } = useAuth()
  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size='large' />
      </div>
    )
  }

  if (session?.must_change_password) return <ForceChangePassword />

  return (
    <Routes>
      <Route path='/login' element={session ? <Navigate to='/' replace /> : <Login />} />
      <Route path='/' element={session ? <AdminLayout /> : <Navigate to='/login' replace />}>
        <Route index element={<RoleHome />} />
        <Route path='overview' element={<PlatformOverview />} />
        <Route path='tenants' element={<Tenants />} />
        <Route path='platform-orders' element={<Orders platform />} />
        <Route path='dashboard' element={<Dashboard />} />
        <Route path='orders' element={<Orders />} />
        <Route path='workbench' element={<Orders />} />
        <Route path='products' element={<Products />} />
        <Route path='teams' element={<Teams />} />
        <Route path='members' element={<Members />} />
        <Route path='guides' element={<Guides />} />
        <Route path='brand' element={<BrandSettings />} />
        <Route path='content/home' element={<PlatformOnly><HomeModulesPage /></PlatformOnly>} />
        <Route path='content/site' element={<PlatformOnly><SiteConfigPage /></PlatformOnly>} />
        <Route path='content/taxonomy' element={<PlatformOnly><TaxonomyPage /></PlatformOnly>} />
        <Route path='content/routes' element={<PlatformOnly><ContentListPage kind='routes' /></PlatformOnly>} />
        <Route path='content/routes/edit/:id' element={<PlatformOnly><RouteEditorPage /></PlatformOnly>} />
        <Route path='content/notes' element={<PlatformOnly><ContentListPage kind='notes' /></PlatformOnly>} />
        <Route path='content/group-products' element={<PlatformOnly><ContentListPage kind='groupProducts' /></PlatformOnly>} />
        <Route path='content/images' element={<PlatformOnly><ContentImagesPage /></PlatformOnly>} />
        <Route path='content/export' element={<PlatformOnly><ContentExportPage /></PlatformOnly>} />
        <Route path='content/releases' element={<PlatformOnly><ContentReleasesPage /></PlatformOnly>} />
      </Route>
      <Route path='*' element={<Navigate to='/' replace />} />
    </Routes>
  )
}

function PlatformOnly({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return session?.is_platform_admin ? <>{children}</> : <Navigate to='/' replace />
}

function RoleHome() {
  const { session, role } = useAuth()
  if (role === 'owner') return <Dashboard />
  if (role === 'leader' || role === 'member') return <Orders />
  if (session?.is_platform_admin) return <PlatformOverview />
  return <Dashboard />
}
