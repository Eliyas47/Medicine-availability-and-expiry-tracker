import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, Plus, Search, Pencil, PowerOff, MapPin, Phone, X } from 'lucide-react'
import toast from 'react-hot-toast'
import pharmacyService from '@/api/pharmacies'
import { getApiErrorMessage, cn } from '@/utils'
import type { Pharmacy } from '@/types'

const emptyForm = {
  name: '', license_number: '', address: '', city: 'Addis Ababa',
  region: 'Addis Ababa', phone: '', email: '',
  expiry_warning_days: 90, stale_stock_days: 30,
}

export function PharmaciesAdminPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Pharmacy | null>(null)
  const [form, setForm] = useState(emptyForm)

  const { data: pharmaciesRes, isLoading } = useQuery({
    queryKey: ['admin-pharmacies', search, activeFilter],
    queryFn: () => pharmacyService.list({
      search: search || undefined,
      is_active: activeFilter || undefined,
      page_size: 100,
    }),
    select: (r) => r.data,
  })

  const saveMutation = useMutation({
    mutationFn: () => editing
      ? pharmacyService.update(editing.id, form)
      : pharmacyService.create(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-pharmacies'] })
      queryClient.invalidateQueries({ queryKey: ['system-dashboard'] })
      toast.success(editing ? 'Pharmacy updated' : 'Pharmacy registered')
      setModalOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => pharmacyService.deactivate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-pharmacies'] })
      toast.success('Pharmacy deactivated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const reactivateMutation = useMutation({
    mutationFn: (id: string) => pharmacyService.update(id, { is_active: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-pharmacies'] })
      toast.success('Pharmacy reactivated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Pharmacy Network Administration</h1>
          <p className="text-sm text-slate-500 mt-0.5">Onboard, configure, and oversee all participating pharmacies in the ERP</p>
        </div>
        <button
          onClick={() => {
            setEditing(null)
            setForm(emptyForm)
            setModalOpen(true)
          }}
          className="btn-primary gap-2"
        >
          <Plus className="h-4 w-4" /> Register Pharmacy
        </button>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search by pharmacy name, city, or region..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input sm:w-44" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
          <option value="">All Pharmacies</option>
          <option value="true">Active Only</option>
          <option value="false">Deactivated</option>
        </select>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !pharmaciesRes?.results.length ? (
          <div className="text-center py-16 text-slate-400">
            <Building2 className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p>No pharmacies found</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Pharmacy</th>
                <th>License #</th>
                <th>Location</th>
                <th>Contact</th>
                <th>Policy Windows</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pharmaciesRes.results.map((ph) => (
                <tr key={ph.id}>
                  <td>
                    <div className="font-semibold text-slate-900">{ph.name}</div>
                    <div className="text-xs text-slate-400">{ph.email || 'No email'}</div>
                  </td>
                  <td className="font-mono text-xs text-slate-700">{ph.license_number}</td>
                  <td>
                    <div className="flex items-center gap-1 text-sm text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" /> {ph.city}, {ph.region}
                    </div>
                    <div className="text-xs text-slate-400">{ph.address}</div>
                  </td>
                  <td className="text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5 text-slate-400" /> {ph.phone}</span>
                  </td>
                  <td className="text-xs text-slate-600">
                    <div>Expiry warn: <strong>{ph.expiry_warning_days}d</strong></div>
                    <div>Stale limit: <strong>{ph.stale_stock_days}d</strong></div>
                  </td>
                  <td>
                    <span className={cn(
                      'text-xs font-medium px-2 py-0.5 rounded-full',
                      ph.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700',
                    )}>
                      {ph.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditing(ph)
                          setForm({
                            name: ph.name,
                            license_number: ph.license_number,
                            address: ph.address,
                            city: ph.city,
                            region: ph.region,
                            phone: ph.phone,
                            email: ph.email || '',
                            expiry_warning_days: ph.expiry_warning_days,
                            stale_stock_days: ph.stale_stock_days,
                          })
                          setModalOpen(true)
                        }}
                        className="btn-ghost p-1.5 text-slate-600"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {ph.is_active ? (
                        <button
                          onClick={() => {
                            if (confirm(`Deactivate ${ph.name}?`)) deactivateMutation.mutate(ph.id)
                          }}
                          className="btn-ghost p-1.5 text-red-600"
                          title="Deactivate"
                        >
                          <PowerOff className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          onClick={() => reactivateMutation.mutate(ph.id)}
                          className="btn-ghost px-2 py-1 text-xs text-green-700"
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{editing ? 'Edit Pharmacy' : 'Register New Pharmacy'}</h2>
              <button onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy Name *</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">EFDA License # *</label>
                <input className="input" value={form.license_number} onChange={(e) => setForm({ ...form, license_number: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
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
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Street Address *</label>
                <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Warning (days)</label>
                <input type="number" className="input" value={form.expiry_warning_days} onChange={(e) => setForm({ ...form, expiry_warning_days: Number(e.target.value) })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stale Stock Limit (days)</label>
                <input type="number" className="input" value={form.stale_stock_days} onChange={(e) => setForm({ ...form, stale_stock_days: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending || !form.name || !form.license_number}
                className="btn-primary"
              >
                {saveMutation.isPending ? 'Saving...' : 'Save Pharmacy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
