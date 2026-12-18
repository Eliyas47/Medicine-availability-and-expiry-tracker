import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, Plus, Send, PackageCheck, XCircle, X } from 'lucide-react'
import toast from 'react-hot-toast'
import transfersService from '@/api/transfers'
import pharmacyService from '@/api/pharmacies'
import inventoryService from '@/api/inventory'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDateTime, getApiErrorMessage, cn } from '@/utils'
import type { TransferStatus } from '@/types'

function trfStatusBadge(status: TransferStatus) {
  const map: Record<TransferStatus, string> = {
    requested: 'bg-blue-100 text-blue-700',
    in_transit: 'bg-amber-100 text-amber-800',
    completed: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
    cancelled: 'bg-slate-100 text-slate-600',
  }
  return map[status]
}

export function TransfersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isSystemAdmin = user?.role === 'system_admin'
  const isAdmin = user?.role === 'pharmacy_admin' || isSystemAdmin
  const myPharmacyId = user?.pharmacy?.id ?? ''

  const [createOpen, setCreateOpen] = useState(false)
  const [fromPharmacy, setFromPharmacy] = useState('')
  const [toPharmacy, setToPharmacy] = useState(myPharmacyId)
  const [sourceBatch, setSourceBatch] = useState('')
  const [quantity, setQuantity] = useState(10)
  const [notes, setNotes] = useState('')

  const { data: transfersRes, isLoading } = useQuery({
    queryKey: ['transfers'],
    queryFn: () => transfersService.list({ page_size: 50 }),
    select: (r) => r.data,
  })

  const { data: pharmacies } = useQuery({
    queryKey: ['pharmacies-dropdown'],
    queryFn: () => pharmacyService.list({ page_size: 100 }),
    select: (r) => r.data.results,
    enabled: createOpen,
  })

  const { data: sourceBatches } = useQuery({
    queryKey: ['transfer-source-batches', fromPharmacy],
    queryFn: () => inventoryService.listBatches({ status: 'active', page_size: 100, ...(fromPharmacy ? { pharmacy: fromPharmacy } as never : {}) }),
    select: (r) => r.data.results.filter((b) => b.pharmacy.id === fromPharmacy && b.quantity > 0),
    enabled: createOpen && !!fromPharmacy,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['transfers'] })
    queryClient.invalidateQueries({ queryKey: ['batches'] })
    queryClient.invalidateQueries({ queryKey: ['inventory-summary'] })
    queryClient.invalidateQueries({ queryKey: ['alerts-feed'] })
  }

  const createMutation = useMutation({
    mutationFn: () => transfersService.create({
      from_pharmacy: fromPharmacy,
      to_pharmacy: toPharmacy,
      notes,
      items: [{ source_batch: sourceBatch, quantity }],
    }),
    onSuccess: () => {
      invalidate()
      toast.success('Stock transfer requested')
      setCreateOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'dispatch' | 'complete' | 'reject' | 'cancel' }) => {
      if (action === 'dispatch') return transfersService.dispatch(id)
      if (action === 'complete') return transfersService.complete(id)
      if (action === 'reject') return transfersService.reject(id)
      return transfersService.cancel(id)
    },
    onSuccess: () => {
      invalidate()
      toast.success('Transfer updated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inter-Pharmacy Stock Transfers</h1>
          <p className="text-sm text-slate-500 mt-0.5">Rebalance near-expiry or surplus medicines across pharmacy branches</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="btn-primary gap-2">
          <Plus className="h-4 w-4" /> Request Transfer
        </button>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !transfersRes?.results.length ? (
          <div className="text-center py-16 text-slate-400">
            <ArrowRightLeft className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-600">No inter-pharmacy transfers yet</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Transfer #</th>
                <th>From → To</th>
                <th>Items</th>
                <th>Requested</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {transfersRes.results.map((t) => {
                const canDispatch = isAdmin && (isSystemAdmin || t.from_pharmacy === myPharmacyId)
                const canComplete = isSystemAdmin || t.to_pharmacy === myPharmacyId
                return (
                  <tr key={t.id}>
                    <td className="font-mono text-xs font-semibold text-slate-800">{t.transfer_number}</td>
                    <td>
                      <div className="font-medium text-slate-900">{t.from_pharmacy_name}</div>
                      <div className="text-xs text-brand-700">→ {t.to_pharmacy_name}</div>
                    </td>
                    <td className="text-xs text-slate-700">
                      {t.items.map((it) => (
                        <div key={it.id}>
                          {it.medicine_name} ({it.medicine_strength}) × <strong>{it.quantity}</strong>
                          <span className="text-slate-400"> · {it.source_batch_number}</span>
                        </div>
                      ))}
                    </td>
                    <td className="text-xs text-slate-500">{formatDateTime(t.requested_at)}</td>
                    <td>
                      <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full capitalize', trfStatusBadge(t.status))}>
                        {t.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {t.status === 'requested' && canDispatch && (
                          <button
                            onClick={() => actionMutation.mutate({ id: t.id, action: 'dispatch' })}
                            className="btn-primary px-2.5 py-1 text-xs gap-1"
                          >
                            <Send className="h-3.5 w-3.5" /> Dispatch
                          </button>
                        )}
                        {t.status === 'in_transit' && canComplete && (
                          <button
                            onClick={() => actionMutation.mutate({ id: t.id, action: 'complete' })}
                            className="btn-primary px-2.5 py-1 text-xs gap-1"
                          >
                            <PackageCheck className="h-3.5 w-3.5" /> Receive
                          </button>
                        )}
                        {t.status === 'requested' && isAdmin && (
                          <button
                            onClick={() => actionMutation.mutate({ id: t.id, action: 'reject' })}
                            className="btn-ghost px-2 py-1 text-xs text-red-600 gap-1"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Request Inter-Pharmacy Transfer</h2>
              <button onClick={() => setCreateOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Source Pharmacy *</label>
                <select className="input" value={fromPharmacy} onChange={(e) => { setFromPharmacy(e.target.value); setSourceBatch('') }}>
                  <option value="">Select source...</option>
                  {pharmacies?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Destination Pharmacy *</label>
                <select className="input" value={toPharmacy} onChange={(e) => setToPharmacy(e.target.value)}>
                  <option value="">Select destination...</option>
                  {pharmacies?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source Batch *</label>
              <select className="input" disabled={!fromPharmacy} value={sourceBatch} onChange={(e) => setSourceBatch(e.target.value)}>
                <option value="">Select batch from source pharmacy...</option>
                {sourceBatches?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.medicine.generic_name} ({b.batch_number}) — {b.quantity} avail · Exp {b.expiry_date}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
                <input type="number" min={1} className="input" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || !fromPharmacy || !toPharmacy || !sourceBatch}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Submitting...' : 'Submit Transfer Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
