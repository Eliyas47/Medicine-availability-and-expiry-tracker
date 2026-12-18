import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Truck, Plus, Search, Pencil, Trash2, Phone, Clock, Star, X } from 'lucide-react'
import toast from 'react-hot-toast'
import procurementService from '@/api/procurement'
import { useAuth } from '@/features/auth/AuthContext'
import { getApiErrorMessage, cn } from '@/utils'
import type { Supplier } from '@/types'

const emptySupplier = {
  name: '', code: '', contact_person: '', phone: '', email: '',
  city: 'Addis Ababa', address: '', tax_id: '', payment_terms: 'Net 30', lead_time_days: 3,
}

export function SuppliersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canEdit = user?.role === 'system_admin' || user?.role === 'pharmacy_admin'
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState(emptySupplier)

  const { data: suppliersRes, isLoading } = useQuery({
    queryKey: ['suppliers', search],
    queryFn: () => procurementService.listSuppliers({ search: search || undefined, page_size: 100 }),
    select: (r) => r.data,
  })

  const saveMutation = useMutation({
    mutationFn: () => editing
      ? procurementService.updateSupplier(editing.id, form)
      : procurementService.createSupplier(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      toast.success(editing ? 'Supplier updated' : 'Supplier added')
      setModalOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => procurementService.deactivateSupplier(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      toast.success('Supplier deactivated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Suppliers &amp; Wholesalers</h1>
          <p className="text-sm text-slate-500 mt-0.5">Approved pharmaceutical distributors, payment terms, and lead times</p>
        </div>
        {canEdit && (
          <button
            onClick={() => {
              setEditing(null)
              setForm(emptySupplier)
              setModalOpen(true)
            }}
            className="btn-primary gap-2"
          >
            <Plus className="h-4 w-4" /> Add Supplier
          </button>
        )}
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search by supplier name, code, or contact..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !suppliersRes?.results.length ? (
          <div className="text-center py-16 text-slate-400">
            <Truck className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-600">No suppliers found</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Supplier</th>
                <th>Contact</th>
                <th>City</th>
                <th>Terms &amp; Lead Time</th>
                <th>Rating</th>
                <th>Status</th>
                {canEdit && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {suppliersRes.results.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-xs text-slate-700">{s.code}</td>
                  <td>
                    <div className="font-medium text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-400">{s.pharmacy_name}</div>
                  </td>
                  <td>
                    <div className="text-sm text-slate-700">{s.contact_person || '—'}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-1"><Phone className="h-3 w-3" /> {s.phone}</div>
                  </td>
                  <td className="text-sm text-slate-600">{s.city || '—'}</td>
                  <td>
                    <div className="text-sm text-slate-700">{s.payment_terms}</div>
                    <div className="text-xs text-slate-400 flex items-center gap-1"><Clock className="h-3 w-3" /> {s.lead_time_days}d lead</div>
                  </td>
                  <td>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {s.rating}
                    </span>
                  </td>
                  <td>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', s.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500')}>
                      {s.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canEdit && (
                    <td>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditing(s)
                            setForm({
                              name: s.name, code: s.code, contact_person: s.contact_person,
                              phone: s.phone, email: s.email, city: s.city, address: s.address,
                              tax_id: s.tax_id, payment_terms: s.payment_terms, lead_time_days: s.lead_time_days,
                            })
                            setModalOpen(true)
                          }}
                          className="btn-ghost p-1.5 text-slate-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {s.is_active && (
                          <button
                            onClick={() => {
                              if (confirm(`Deactivate ${s.name}?`)) deactivateMutation.mutate(s.id)
                            }}
                            className="btn-ghost p-1.5 text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{editing ? 'Edit Supplier' : 'Add Supplier'}</h2>
              <button onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name *</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
                <input className="input" placeholder="SUP-001" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
                <input className="input" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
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
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Terms</label>
                <input className="input" value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lead Time (days)</label>
                <input type="number" className="input" value={form.lead_time_days} onChange={(e) => setForm({ ...form, lead_time_days: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending || !form.name || !form.code || !form.phone}
                className="btn-primary"
              >
                {saveMutation.isPending ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
