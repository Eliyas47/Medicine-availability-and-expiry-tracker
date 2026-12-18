import { useEffect, useRef, useState } from 'react'
import { Outlet, NavLink, useNavigate, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import inventoryService from '@/api/inventory'
import { cn, toTitleCase } from '@/utils'
import {
  LayoutDashboard, Package, Layers, ArrowLeftRight,
  AlertTriangle, Bell, FileText, Building2, BookOpen,
  Users, ScrollText, Settings, Pill, LogOut, User,
  ChevronDown, Menu, ShoppingCart, Truck, ClipboardList,
  ArrowRightLeft, Wallet, Globe, ShieldCheck, ExternalLink,
} from 'lucide-react'

interface NavItem {
  to: string
  label: string
  icon: React.ElementType
  roles?: string[]
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Operations',
    items: [
      { to: '/dashboard/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/dashboard/pos', label: 'POS & Dispensing', icon: ShoppingCart },
      { to: '/dashboard/inventory', label: 'Inventory', icon: Package },
      { to: '/dashboard/batches', label: 'Batches', icon: Layers },
      { to: '/dashboard/movements', label: 'Movements', icon: ArrowLeftRight },
    ],
  },
  {
    title: 'Procurement & Stock',
    items: [
      { to: '/dashboard/procurement/suppliers', label: 'Suppliers', icon: Truck },
      { to: '/dashboard/procurement/orders', label: 'Purchase Orders', icon: ClipboardList },
      { to: '/dashboard/transfers', label: 'Stock Transfers', icon: ArrowRightLeft },
    ],
  },
  {
    title: 'Compliance & Finance',
    items: [
      { to: '/dashboard/expiry', label: 'Expiry & Disposal', icon: AlertTriangle },
      { to: '/dashboard/alerts', label: 'Low-Stock Alerts', icon: Bell },
      { to: '/dashboard/finance', label: 'Finance & P&L', icon: Wallet },
      { to: '/dashboard/reports', label: 'Reports', icon: FileText },
    ],
  },
  {
    title: 'Branch',
    items: [
      { to: '/dashboard/pharmacy', label: 'Pharmacy Profile', icon: Building2 },
      { to: '/dashboard/users', label: 'Staff & Access', icon: Users, roles: ['system_admin', 'pharmacy_admin'] },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/dashboard/admin/pharmacies', label: 'Pharmacy Network', icon: ShieldCheck, roles: ['system_admin'] },
      { to: '/dashboard/medicines', label: 'Medicine Catalog', icon: BookOpen, roles: ['system_admin'] },
      { to: '/dashboard/audit', label: 'Audit Trail', icon: ScrollText, roles: ['system_admin'] },
      { to: '/dashboard/settings', label: 'System Settings', icon: Settings, roles: ['system_admin'] },
    ],
  },
]

function getInitials(name?: string) {
  if (!name) return 'U'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

function SidebarLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  return (
    <NavLink
      to={item.to}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm transition-colors',
          isActive
            ? 'bg-slate-900 text-white font-medium'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        )
      }
    >
      <item.icon className="h-4 w-4 flex-shrink-0 opacity-80" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

function Sidebar({ onClose }: { onClose?: () => void }) {
  const { user } = useAuth()

  return (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-14 items-center gap-2.5 px-4 border-b border-slate-200">
        <div className="h-7 w-7 rounded-md bg-brand-600 text-white flex items-center justify-center">
          <Pill className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <span className="font-semibold text-sm text-slate-900 block leading-tight">MedTracker</span>
          <span className="text-[11px] text-slate-400 block leading-tight">Pharmacy ERP</span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || (user && item.roles.includes(user.role)),
          )
          if (visibleItems.length === 0) return null
          return (
            <div key={group.title} className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              {visibleItems.map((item) => (
                <SidebarLink key={item.to} item={item} onClick={onClose} />
              ))}
            </div>
          )
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <Link
          to="/search"
          onClick={onClose}
          className="flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <span className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-brand-600" />
            Public Search Portal
          </span>
          <ExternalLink className="h-3 w-3 text-slate-400" />
        </Link>
      </div>
    </div>
  )
}

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const alertsRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const { data: alertsFeed } = useQuery({
    queryKey: ['alerts-feed', user?.id],
    queryFn: () => inventoryService.getAlertsFeed(),
    select: (r) => r.data,
    refetchInterval: 60000,
    enabled: !!user?.id,
  })

  const handleLogout = async () => {
    setProfileOpen(false)
    await logout()
    navigate('/auth/login')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="hidden lg:flex lg:flex-col lg:w-60 flex-shrink-0">
        <Sidebar />
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 flex flex-col">
            <Sidebar onClose={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button
            className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 min-w-0">
            <Building2 className="h-4 w-4 text-slate-400 flex-shrink-0" />
            <span className="font-medium text-slate-800 truncate">
              {user?.pharmacy?.name ?? (user?.role === 'system_admin' ? 'All Pharmacies' : 'No Pharmacy Assigned')}
            </span>
          </div>

          <div className="flex-1" />

          {/* Alerts Bell */}
          <div className="relative" ref={alertsRef}>
            <button
              onClick={() => { setAlertsOpen((v) => !v); setProfileOpen(false) }}
              className="relative p-2 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {(alertsFeed?.total_alerts ?? 0) > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-600 ring-2 ring-white" />
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-lg border border-slate-200 shadow-lg z-50 overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70">
                  <span className="text-xs font-semibold text-slate-700">
                    Alerts &amp; Pending Tasks ({alertsFeed?.total_alerts ?? 0})
                  </span>
                  <button onClick={() => setAlertsOpen(false)} className="text-xs text-slate-400 hover:text-slate-600">
                    Close
                  </button>
                </div>
                {!alertsFeed?.alerts.length ? (
                  <p className="text-xs text-slate-400 py-6 text-center">No active alerts</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {alertsFeed.alerts.map((al) => (
                      <Link
                        key={al.id}
                        to={al.to}
                        onClick={() => setAlertsOpen(false)}
                        className="block px-3.5 py-2.5 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            'h-1.5 w-1.5 rounded-full flex-shrink-0',
                            al.severity === 'critical' ? 'bg-red-600' :
                            al.severity === 'warning' ? 'bg-amber-500' : 'bg-blue-500',
                          )} />
                          <span className="text-xs font-medium text-slate-800">{al.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 pl-3.5">{al.description}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Top-right Profile Menu */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => { setProfileOpen((v) => !v); setAlertsOpen(false) }}
              className="flex items-center gap-2.5 py-1 px-1.5 rounded-md hover:bg-slate-100 transition-colors text-left"
              aria-label="Account menu"
            >
              <div className="h-8 w-8 rounded-md bg-slate-800 text-white flex items-center justify-center text-xs font-semibold tracking-tight">
                {getInitials(user?.full_name)}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-sm font-medium text-slate-800 max-w-[150px] truncate">
                  {user?.full_name}
                </div>
                <div className="text-[11px] text-slate-500">
                  {user?.role ? toTitleCase(user.role) : ''}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-lg border border-slate-200 shadow-lg z-50 py-1">
                <div className="px-3.5 py-2.5 border-b border-slate-100">
                  <p className="text-sm font-medium text-slate-900 truncate">{user?.full_name}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                </div>

                <div className="py-1">
                  <Link
                    to="/dashboard/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <User className="h-4 w-4 text-slate-400" />
                    My Profile &amp; Security
                  </Link>
                  {user?.pharmacy && (
                    <Link
                      to="/dashboard/pharmacy"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Building2 className="h-4 w-4 text-slate-400" />
                      Pharmacy Settings
                    </Link>
                  )}
                  {user?.role === 'system_admin' && (
                    <Link
                      to="/dashboard/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      System Configuration
                    </Link>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
