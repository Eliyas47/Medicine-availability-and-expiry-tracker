import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '@/features/auth/AuthContext'
import inventoryService from '@/api/inventory'
import pharmacyService from '@/api/pharmacies'
import { formatCurrency, formatRelativeTime, getApiErrorMessage, cn } from '@/utils'
import {
  Package, Bell, XCircle, Activity, RefreshCw,
  ShoppingCart, ClipboardList, Plus, Building2, Users,
  BookOpen, TrendingUp,
} from 'lucide-react'
import {
  PieChart, Pie, Cell, Tooltip, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import type { PharmacyDashboardStats, SystemDashboardStats } from '@/types'

const COLORS = ['#0d9488', '#14b8a6', '#2dd4bf', '#5eead4', '#99f6e4', '#f59e0b', '#ef4444']

function StatCard({ label, value, icon: Icon, color, sub }: {
  label: string; value: string | number; icon: React.ElementType; color: string; sub?: string
}) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-2xl font-bold text-slate-900 truncate">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200 rounded ${className}`} />
}

export function DashboardOverviewPage() {
  const { user } = useAuth()
  if (user?.role === 'system_admin') {
    return <SystemAdminCommandCenter />
  }
  return <PharmacyDashboard />
}

function SystemAdminCommandCenter() {
  const { user } = useAuth()
  const { data: sys, isLoading, error, refetch } = useQuery({
    queryKey: ['system-dashboard'],
    queryFn: () => inventoryService.getSystemDashboard(),
    select: (r) => r.data as SystemDashboardStats,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  if (error || !sys) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-6 text-center">
        <p className="text-red-700 font-medium">Failed to load system admin command center</p>
        <button onClick={() => refetch()} className="btn-secondary mt-3 gap-2">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Network Administration
          </p>
          <h1 className="text-2xl font-semibold text-slate-900">ERP Network Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {user?.full_name} — consolidated view across all registered pharmacies
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/dashboard/admin/pharmacies" className="btn-secondary gap-2 text-sm">
            <Building2 className="h-4 w-4" /> Pharmacies
          </Link>
          <Link to="/dashboard/users" className="btn-primary gap-2 text-sm">
            <Users className="h-4 w-4" /> Users
          </Link>
          <button onClick={() => refetch()} className="btn-ghost gap-2 text-sm">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Pharmacies"
          value={sys.total_pharmacies}
          sub={`${sys.inactive_pharmacies} inactive`}
          icon={Building2}
          color="bg-brand-100 text-brand-700"
        />
        <StatCard
          label="Network Stock Value"
          value={formatCurrency(sys.total_network_stock_value)}
          sub={`${sys.total_batches} total batches`}
          icon={Package}
          color="bg-blue-100 text-blue-700"
        />
        <StatCard
          label="30-Day Network Sales"
          value={formatCurrency(sys.total_network_revenue_30d)}
          sub="Completed POS & Rx invoices"
          icon={TrendingUp}
          color="bg-green-100 text-green-700"
        />
        <StatCard
          label="Active Users & Catalog"
          value={`${sys.total_users} / ${sys.total_medicines}`}
          sub={`${sys.total_categories} medicine categories`}
          icon={BookOpen}
          color="bg-purple-100 text-purple-700"
        />
      </div>

      {/* Risk & Pending Approvals Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          { label: 'Low Stock', value: sys.system_low_stock, color: 'text-orange-600', to: '/dashboard/alerts' },
          { label: 'Expiring Soon', value: sys.system_expiring_soon, color: 'text-amber-600', to: '/dashboard/expiry' },
          { label: 'Expired Stock', value: sys.system_expired, color: 'text-red-600', to: '/dashboard/expiry' },
          { label: 'Pending Corrections', value: sys.pending_corrections, color: 'text-blue-600', to: '/dashboard/movements' },
          { label: 'Active POs', value: sys.pending_purchase_orders, color: 'text-indigo-600', to: '/dashboard/procurement/orders' },
          { label: 'Open Transfers', value: sys.pending_transfers, color: 'text-teal-600', to: '/dashboard/transfers' },
        ].map((item) => (
          <Link key={item.label} to={item.to} className="card p-3.5 text-center hover:border-brand-400 transition-colors">
            <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
            <p className="text-xs text-slate-500 mt-1">{item.label}</p>
          </Link>
        ))}
      </div>

      {/* Charts + Pharmacy Breakdown */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 card p-5">
          <h2 className="font-semibold text-slate-900 mb-4">14-Day Network Revenue Trend</h2>
          {sys.revenue_trend.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">No sales recorded in the past 14 days</div>
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={sys.revenue_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue (ETB)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="lg:col-span-7 card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Pharmacy Network Performance</h2>
            <Link to="/dashboard/admin/pharmacies" className="text-xs text-brand-700 font-medium hover:underline">
              Manage all →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Pharmacy</th>
                  <th>Active</th>
                  <th>Expiring</th>
                  <th>Expired</th>
                  <th>Stock Value</th>
                  <th>30d Revenue</th>
                </tr>
              </thead>
              <tbody>
                {sys.pharmacy_breakdown.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.city}</div>
                    </td>
                    <td className="font-medium">{p.active_batches}</td>
                    <td className={cn(p.expiring_soon > 0 ? 'text-amber-600 font-semibold' : 'text-slate-500')}>{p.expiring_soon}</td>
                    <td className={cn(p.expired > 0 ? 'text-red-600 font-semibold' : 'text-slate-500')}>{p.expired}</td>
                    <td className="text-sm">{formatCurrency(p.stock_value)}</td>
                    <td className="font-semibold text-brand-700">{formatCurrency(p.revenue_30d)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Audit Events */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Recent System Audit Activity</h2>
          <Link to="/dashboard/audit" className="text-xs text-brand-700 font-medium hover:underline">Full audit log →</Link>
        </div>
        {sys.recent_audit_logs.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-400">No audit events recorded yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Model</th>
                  <th>Record</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {sys.recent_audit_logs.map((log) => (
                  <tr key={log.id}>
                    <td className="text-sm text-slate-700">{log.user_email}</td>
                    <td><span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">{log.action}</span></td>
                    <td className="font-mono text-xs text-slate-600">{log.model_name}</td>
                    <td className="text-sm text-slate-700 max-w-xs truncate">{log.object_repr}</td>
                    <td className="text-xs text-slate-400">{formatRelativeTime(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function PharmacyDashboard() {
  const { user } = useAuth()

  const { data: response, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', 'pharmacy', user?.id],
    queryFn: () => inventoryService.getPharmacyDashboard(),
    select: (r) => r.data as PharmacyDashboardStats,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-6 text-center">
        <p className="text-red-700 font-medium">Failed to load dashboard</p>
        <button onClick={() => refetch()} className="btn-secondary mt-3 gap-2">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    )
  }

  const d = response!
  if (!d?.pharmacy) {
    return <PharmacyOnboardingCard />
  }
  const stats = d.stats

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{d.pharmacy.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Welcome back, {user?.full_name?.split(' ')[0]} · ERP Operations Console
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/dashboard/pos" className="btn-primary gap-1.5 text-sm">
            <ShoppingCart className="h-4 w-4" /> POS Sale
          </Link>
          <Link to="/dashboard/procurement/orders" className="btn-secondary gap-1.5 text-sm">
            <ClipboardList className="h-4 w-4" /> Purchase Orders
          </Link>
          <Link to="/dashboard/batches/new" className="btn-secondary gap-1.5 text-sm">
            <Plus className="h-4 w-4" /> Add Batch
          </Link>
          <button onClick={() => refetch()} className="btn-ghost gap-2 text-sm">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Medicines" value={stats.total_medicines} icon={Package} color="bg-brand-100 text-brand-600" />
        <StatCard label="Active Batches" value={stats.active_batches} icon={Activity} color="bg-green-100 text-green-600" />
        <StatCard label="Low Stock Items" value={stats.low_stock_items} icon={Bell} color="bg-orange-100 text-orange-600" />
        <StatCard label="Expired Batches" value={stats.expired_batches} icon={XCircle} color="bg-red-100 text-red-600" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Expiring this week', value: d.expiry_breakdown.this_week, color: 'text-red-600' },
          { label: 'Expiring this month', value: d.expiry_breakdown.this_month, color: 'text-orange-500' },
          { label: 'Within warning window', value: d.expiry_breakdown.within_warning_window, color: 'text-amber-600' },
          { label: 'Depleted items', value: stats.depleted_items, color: 'text-slate-500' },
        ].map((s) => (
          <div key={s.label} className="card p-4 text-center">
            <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-xs text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Stock by Category</h2>
          {d.stock_by_category.length === 0 ? (
            <div className="flex items-center justify-center h-48 text-slate-400 text-sm">No category data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={d.stock_by_category} cx="50%" cy="50%" outerRadius={80}
                  dataKey="usable_quantity" nameKey="category" label={({ category }) => category}>
                  {d.stock_by_category.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => [`${v} units`, 'Quantity']} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Inventory Summary</h2>
          <dl className="space-y-3">
            {[
              { label: 'Total batches', value: stats.total_batches },
              { label: 'Active batches', value: stats.active_batches },
              { label: 'Expiring soon', value: stats.expiring_soon_batches },
              { label: 'Expired (with stock)', value: stats.expired_batches },
              { label: 'Depleted', value: stats.depleted_items },
              { label: 'Stock value (approx.)', value: formatCurrency(stats.total_usable_stock_value) },
            ].map((item) => (
              <div key={item.label} className="flex justify-between items-center py-1 border-b border-slate-100 last:border-0">
                <dt className="text-sm text-slate-600">{item.label}</dt>
                <dd className="text-sm font-semibold text-slate-900">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="card">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Recent Movements</h2>
          <Link to="/dashboard/movements" className="text-xs text-brand-700 font-medium hover:underline">View all →</Link>
        </div>
        {d.recent_movements.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-sm">No movements yet</div>
        ) : (
          <div className="table-container rounded-none border-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>By</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {d.recent_movements.map((m) => (
                  <tr key={m.id}>
                    <td className="font-medium text-slate-800">{m.medicine_name}</td>
                    <td>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${
                        m.movement_type === 'received' || m.movement_type === 'returned' || m.movement_type === 'transfer_in' ? 'bg-green-100 text-green-700' :
                        m.movement_type === 'sold' || m.movement_type === 'dispensed' ? 'bg-blue-100 text-blue-700' :
                        m.movement_type === 'expired_removal' ? 'bg-red-100 text-red-700' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {m.movement_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className={m.quantity > 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                      {m.quantity > 0 ? '+' : ''}{m.quantity}
                    </td>
                    <td className="text-slate-500">{m.performed_by_name ?? '—'}</td>
                    <td className="text-slate-400 text-xs">{formatRelativeTime(m.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function PharmacyOnboardingCard() {
  const { user, refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    name: '',
    license_number: '',
    address: '',
    city: 'Addis Ababa',
    region: 'Addis Ababa',
    phone: user?.phone || '',
    email: user?.email || '',
  })

  const mutation = useMutation({
    mutationFn: () => pharmacyService.registerMine(form),
    onSuccess: async () => {
      await refreshUser()
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Pharmacy registered! Welcome to MedTracker ERP.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="max-w-2xl mx-auto space-y-6 py-4">
      <div className="card p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center flex-shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Complete Your Pharmacy Setup</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Your account ({user?.email}) is not assigned to a pharmacy yet. Register your pharmacy below to start managing inventory, or ask your Pharmacy Admin to add your email under <strong>Staff &amp; Users</strong>.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy Name *</label>
            <input className="input" placeholder="e.g. Selam Pharmacy" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">EFDA License # *</label>
            <input className="input" placeholder="e.g. EFDA-AA-4001" value={form.license_number} onChange={(e) => setForm({ ...form, license_number: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
            <input className="input" placeholder="+251911000000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
            <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Region *</label>
            <input className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Street Address *</label>
            <input className="input" placeholder="Bole Road, Addis Ababa" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !form.name || !form.license_number || !form.address || !form.phone}
            className="btn-primary gap-2"
          >
            <Plus className="h-4 w-4" />
            {mutation.isPending ? 'Registering Pharmacy...' : 'Register My Pharmacy & Launch ERP'}
          </button>
        </div>
      </div>
    </div>
  )
}
