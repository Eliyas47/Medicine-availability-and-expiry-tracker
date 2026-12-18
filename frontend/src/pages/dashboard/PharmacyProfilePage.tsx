import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, Save, Users, SlidersHorizontal, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import pharmacyService from '@/api/pharmacies'
import medicineService from '@/api/medicines'
import { useAuth } from '@/features/auth/AuthContext'
import { getApiErrorMessage, cn } from '@/utils'

export function PharmacyProfilePage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const pharmacyId = user?.pharmacy?.id
  const canEdit = user?.role === 'pharmacy_admin' || user?.role === 'system_admin'
  const [tab, setTab] = useState<'profile' | 'thresholds' | 'staff'>('profile')

  const { data: pharmacy, isLoading } = useQuery({
    queryKey: ['pharmacy-detail', pharmacyId],
    queryFn: () => pharmacyService.get(pharmacyId!),
    select: (r) => r.data,
    enabled: !!pharmacyId,
  })

  const [form, setForm] = useState({
    name: '', address: '', city: '', region: '', phone: '', email: '',
    expiry_warning_days: 90, stale_stock_days: 30,
  })

  useEffect(() => {
    if (pharmacy) {
      setForm({
        name: pharmacy.name,
        address: pharmacy.address,
        city: pharmacy.city,
        region: pharmacy.region,
        phone: pharmacy.phone,
        email: pharmacy.email || '',
        expiry_warning_days: pharmacy.expiry_warning_days,
        stale_stock_days: pharmacy.stale_stock_days,
      })
    }
  }, [pharmacy])

  const updateMutation = useMutation({
    mutationFn: () => pharmacyService.update(pharmacyId!, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pharmacy-detail', pharmacyId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Pharmacy profile updated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  // Thresholds
  const { data: thresholds } = useQuery({
    queryKey: ['pharmacy-thresholds', pharmacyId],
    queryFn: () => pharmacyService.listThresholds(pharmacyId!, { page_size: 200 }),
    select: (r) => r.data.results,
    enabled: !!pharmacyId && tab === 'thresholds',
  })

  const { data: medicines } = useQuery({
    queryKey: ['medicines-dropdown'],
    queryFn: () => medicineService.list({ page_size: 200 }),
    select: (r) => r.data.results,
    enabled: !!pharmacyId && tab === 'thresholds',
  })

  const [newThresholdMed, setNewThresholdMed] = useState('')
  const [newThresholdQty, setNewThresholdQty] = useState(20)

  const addThresholdMutation = useMutation({
    mutationFn: () => pharmacyService.createThreshold(pharmacyId!, {
      medicine: newThresholdMed,
      minimum_stock_threshold: newThresholdQty,
      is_tracked: true,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pharmacy-thresholds', pharmacyId] })
      toast.success('Medicine threshold added')
      setNewThresholdMed('')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deleteThresholdMutation = useMutation({
    mutationFn: (id: string) => pharmacyService.deleteThreshold(pharmacyId!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pharmacy-thresholds', pharmacyId] })
      toast.success('Threshold removed')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  // Staff
  const { data: members } = useQuery({
    queryKey: ['pharmacy-members', pharmacyId],
    queryFn: () => pharmacyService.getMembers(pharmacyId!),
    select: (r) => r.data,
    enabled: !!pharmacyId && tab === 'staff',
  })

  if (!pharmacyId) {
    return (
      <div className="card p-8 text-center text-slate-500">
        <Building2 className="h-10 w-10 mx-auto mb-3 text-slate-300" />
        <p className="font-medium text-slate-700">No pharmacy assigned to your account</p>
        <p className="text-sm mt-1">Use the System Admin &gt; Pharmacy Network page to manage all pharmacies.</p>
      </div>
    )
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
  }

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{pharmacy?.name}</h1>
        <p className="text-sm text-slate-500 mt-0.5">License #{pharmacy?.license_number} · {pharmacy?.city}, {pharmacy?.region}</p>
      </div>

      <div className="flex border-b border-slate-200">
        {[
          { id: 'profile', label: 'Profile & Rules', icon: Building2 },
          { id: 'thresholds', label: 'Stock Thresholds', icon: SlidersHorizontal },
          { id: 'staff', label: 'Assigned Staff', icon: Users },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 -mb-px flex items-center gap-2',
              tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500',
            )}
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy Name</label>
              <input className="input" disabled={!canEdit} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input className="input" disabled={!canEdit} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input className="input" disabled={!canEdit} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input className="input" disabled={!canEdit} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Region</label>
              <input className="input" disabled={!canEdit} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input className="input" disabled={!canEdit} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Warning Window (days)</label>
              <input type="number" className="input" disabled={!canEdit} value={form.expiry_warning_days} onChange={(e) => setForm({ ...form, expiry_warning_days: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stale Stock Threshold (days)</label>
              <input type="number" className="input" disabled={!canEdit} value={form.stale_stock_days} onChange={(e) => setForm({ ...form, stale_stock_days: Number(e.target.value) })} />
            </div>
          </div>
          {canEdit && (
            <div className="flex justify-end pt-2">
              <button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending} className="btn-primary gap-2">
                <Save className="h-4 w-4" /> {updateMutation.isPending ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'thresholds' && (
        <div className="space-y-4">
          {canEdit && (
            <div className="card p-4 flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">Medicine</label>
                <select className="input" value={newThresholdMed} onChange={(e) => setNewThresholdMed(e.target.value)}>
                  <option value="">Select medicine...</option>
                  {medicines?.map((m) => (
                    <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                  ))}
                </select>
              </div>
              <div className="w-40">
                <label className="block text-xs font-medium text-slate-700 mb-1">Min Threshold</label>
                <input type="number" min={1} className="input" value={newThresholdQty} onChange={(e) => setNewThresholdQty(Number(e.target.value))} />
              </div>
              <button
                onClick={() => addThresholdMutation.mutate()}
                disabled={!newThresholdMed || addThresholdMutation.isPending}
                className="btn-primary gap-1"
              >
                <Plus className="h-4 w-4" /> Add Rule
              </button>
            </div>
          )}

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Strength</th>
                  <th>Minimum Threshold</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {thresholds?.map((t) => (
                  <tr key={t.id}>
                    <td className="font-medium text-slate-900">{t.medicine_name}</td>
                    <td>{t.medicine_strength}</td>
                    <td className="font-semibold text-brand-700">{t.minimum_stock_threshold} units</td>
                    {canEdit && (
                      <td>
                        <button onClick={() => deleteThresholdMutation.mutate(t.id)} className="btn-ghost p-1.5 text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {members?.map((m) => (
                <tr key={m.id}>
                  <td className="font-medium text-slate-900">{m.user.full_name}</td>
                  <td>{m.user.email}</td>
                  <td className="capitalize">{m.role.replace('_', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
