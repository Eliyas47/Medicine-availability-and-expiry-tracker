import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardList, Plus, CheckCircle, Send, PackageCheck,
  XCircle, Sparkles, X, Trash2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import procurementService from '@/api/procurement'
import medicineService from '@/api/medicines'
import pharmacyService from '@/api/pharmacies'
import { useAuth } from '@/features/auth/AuthContext'
import { formatCurrency, formatDate, getApiErrorMessage, cn } from '@/utils'
import type { PurchaseOrder, POStatus } from '@/types'

function statusBadge(status: POStatus) {
  const map: Record<POStatus, string> = {
    draft: 'bg-slate-100 text-slate-700',
    submitted: 'bg-blue-100 text-blue-700',
    approved: 'bg-indigo-100 text-indigo-700',
    partially_received: 'bg-amber-100 text-amber-800',
    received: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
  }
  return map[status] ?? 'bg-slate-100 text-slate-600'
}

export function PurchaseOrdersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAdmin = user?.role === 'pharmacy_admin' || user?.role === 'system_admin'
  const isSystemAdmin = user?.role === 'system_admin'

  const [statusFilter, setStatusFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null)

  // New PO form
  const [poPharmacy, setPoPharmacy] = useState('')
  const [poSupplier, setPoSupplier] = useState('')
  const [poExpected, setPoExpected] = useState('')
  const [poNotes, setPoNotes] = useState('')
  const [poItems, setPoItems] = useState<Array<{ medicine: string; quantity_ordered: number; unit_cost: string }>>([
    { medicine: '', quantity_ordered: 50, unit_cost: '10.00' },
  ])

  // GRN receiving rows
  const [grnRows, setGrnRows] = useState<Array<{
    item_id: string
    medicine_name: string
    remaining: number
    quantity_received: number
    batch_number: string
    expiry_date: string
  }>>([])

  const { data: ordersRes, isLoading } = useQuery({
    queryKey: ['purchase-orders', statusFilter],
    queryFn: () => procurementService.listOrders({ status: statusFilter || undefined, page_size: 50 }),
    select: (r) => r.data,
  })

  const { data: reorderSuggestions } = useQuery({
    queryKey: ['reorder-suggestions'],
    queryFn: () => procurementService.suggestReorder(),
    select: (r) => r.data.results,
  })

  const { data: suppliers } = useQuery({
    queryKey: ['suppliers-dropdown'],
    queryFn: () => procurementService.listSuppliers({ is_active: 'true', page_size: 100 }),
    select: (r) => r.data.results,
    enabled: createOpen,
  })

  const { data: medicines } = useQuery({
    queryKey: ['medicines-dropdown'],
    queryFn: () => medicineService.list({ page_size: 200 }),
    select: (r) => r.data.results,
    enabled: createOpen,
  })

  const { data: pharmacies } = useQuery({
    queryKey: ['pharmacies-dropdown'],
    queryFn: () => pharmacyService.list({ page_size: 100 }),
    select: (r) => r.data.results,
    enabled: createOpen && isSystemAdmin,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
    queryClient.invalidateQueries({ queryKey: ['batches'] })
    queryClient.invalidateQueries({ queryKey: ['inventory-summary'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['alerts-feed'] })
  }

  const createMutation = useMutation({
    mutationFn: () => procurementService.createOrder({
      pharmacy: isSystemAdmin ? poPharmacy : undefined,
      supplier: poSupplier,
      expected_delivery_date: poExpected || null,
      notes: poNotes,
      items: poItems.filter((i) => i.medicine && i.quantity_ordered > 0),
    }),
    onSuccess: () => {
      invalidateAll()
      toast.success('Purchase Order created')
      setCreateOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'approve' | 'cancel' }) => {
      if (action === 'submit') return procurementService.submitOrder(id)
      if (action === 'approve') return procurementService.approveOrder(id)
      return procurementService.cancelOrder(id)
    },
    onSuccess: () => {
      invalidateAll()
      toast.success('Purchase order updated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const receiveMutation = useMutation({
    mutationFn: () => procurementService.receiveOrder(
      receivingPo!.id,
      grnRows
        .filter((r) => r.quantity_received > 0)
        .map((r) => ({
          item_id: r.item_id,
          quantity_received: r.quantity_received,
          batch_number: r.batch_number,
          expiry_date: r.expiry_date,
        })),
    ),
    onSuccess: (res) => {
      invalidateAll()
      toast.success(`Goods received! Created ${res.data.batches_created} new inventory batch(es).`)
      setReceivingPo(null)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const openGrnModal = (po: PurchaseOrder) => {
    const defaultExp = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
    const rows = po.items
      .filter((i) => i.quantity_ordered > i.quantity_received)
      .map((i, idx) => ({
        item_id: i.id,
        medicine_name: `${i.medicine_name} (${i.medicine_strength})`,
        remaining: i.quantity_ordered - i.quantity_received,
        quantity_received: i.quantity_ordered - i.quantity_received,
        batch_number: `${po.po_number.replace('PO-', 'B')}-${idx + 1}`,
        expiry_date: defaultExp,
      }))
    setGrnRows(rows)
    setReceivingPo(po)
  }

  const prefillFromReorder = () => {
    if (!reorderSuggestions?.length) return
    setPoItems(
      reorderSuggestions.slice(0, 8).map((s) => ({
        medicine: s.medicine_id,
        quantity_ordered: s.suggested_order_qty,
        unit_cost: '10.00',
      })),
    )
    if (isSystemAdmin && reorderSuggestions[0]) {
      setPoPharmacy(reorderSuggestions[0].pharmacy_id)
    }
    setPoNotes('Auto-generated from low-stock reorder suggestions')
    setCreateOpen(true)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Purchase Orders &amp; GRN</h1>
          <p className="text-sm text-slate-500 mt-0.5">Order stock from suppliers and receive deliveries directly into inventory batches</p>
        </div>
        <div className="flex gap-2">
          {reorderSuggestions && reorderSuggestions.length > 0 && (
            <button onClick={prefillFromReorder} className="btn-secondary gap-2 text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100">
              <Sparkles className="h-4 w-4" /> Smart Reorder ({reorderSuggestions.length})
            </button>
          )}
          <button onClick={() => setCreateOpen(true)} className="btn-primary gap-2">
            <Plus className="h-4 w-4" /> New Purchase Order
          </button>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-2">
        {['', 'draft', 'submitted', 'approved', 'partially_received', 'received', 'cancelled'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={cn(
              'px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-colors',
              statusFilter === st ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50',
            )}
          >
            {st ? st.replace('_', ' ') : 'All Orders'}
          </button>
        ))}
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !ordersRes?.results.length ? (
          <div className="text-center py-16 text-slate-400">
            <ClipboardList className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-600">No purchase orders found</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                {isSystemAdmin && <th>Pharmacy</th>}
                <th>Items</th>
                <th>Order Date</th>
                <th>Total</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ordersRes.results.map((po) => (
                <tr key={po.id}>
                  <td className="font-mono text-xs font-semibold text-slate-800">{po.po_number}</td>
                  <td>
                    <div className="font-medium text-slate-900">{po.supplier_name}</div>
                    <div className="text-xs text-slate-400">{po.supplier_code}</div>
                  </td>
                  {isSystemAdmin && <td className="text-sm text-slate-600">{po.pharmacy_name}</td>}
                  <td className="text-xs text-slate-600">
                    {po.items.map((it) => (
                      <div key={it.id}>
                        {it.medicine_name}: {it.quantity_received}/{it.quantity_ordered}
                      </div>
                    ))}
                  </td>
                  <td className="text-sm text-slate-500">{formatDate(po.order_date)}</td>
                  <td className="font-semibold text-slate-900">{formatCurrency(po.total_amount)}</td>
                  <td>
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full capitalize', statusBadge(po.status))}>
                      {po.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {po.status === 'draft' && (
                        <button
                          onClick={() => actionMutation.mutate({ id: po.id, action: 'submit' })}
                          className="btn-ghost px-2 py-1 text-xs text-blue-700 gap-1"
                        >
                          <Send className="h-3.5 w-3.5" /> Submit
                        </button>
                      )}
                      {isAdmin && (po.status === 'draft' || po.status === 'submitted') && (
                        <button
                          onClick={() => actionMutation.mutate({ id: po.id, action: 'approve' })}
                          className="btn-ghost px-2 py-1 text-xs text-indigo-700 gap-1"
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {(po.status === 'approved' || po.status === 'partially_received') && (
                        <button
                          onClick={() => openGrnModal(po)}
                          className="btn-primary px-2.5 py-1 text-xs gap-1"
                        >
                          <PackageCheck className="h-3.5 w-3.5" /> Receive
                        </button>
                      )}
                      {isAdmin && (po.status === 'draft' || po.status === 'submitted' || po.status === 'approved') && (
                        <button
                          onClick={() => actionMutation.mutate({ id: po.id, action: 'cancel' })}
                          className="btn-ghost px-2 py-1 text-xs text-red-600 gap-1"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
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

      {/* Create PO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card p-6 w-full max-w-2xl space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Create Purchase Order</h2>
              <button onClick={() => setCreateOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {isSystemAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy *</label>
                  <select className="input" value={poPharmacy} onChange={(e) => setPoPharmacy(e.target.value)}>
                    <option value="">Select pharmacy...</option>
                    {pharmacies?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier *</label>
                <select className="input" value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)}>
                  <option value="">Select supplier...</option>
                  {suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expected Delivery</label>
                <input type="date" className="input" value={poExpected} onChange={(e) => setPoExpected(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Order Line Items</label>
                <button
                  type="button"
                  onClick={() => setPoItems([...poItems, { medicine: '', quantity_ordered: 20, unit_cost: '10.00' }])}
                  className="text-xs text-brand-700 font-medium hover:underline"
                >
                  + Add Line
                </button>
              </div>
              {poItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    className="input col-span-6"
                    value={item.medicine}
                    onChange={(e) => {
                      const next = [...poItems]
                      next[idx].medicine = e.target.value
                      setPoItems(next)
                    }}
                  >
                    <option value="">Select medicine...</option>
                    {medicines?.map((m) => (
                      <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    className="input col-span-2"
                    value={item.quantity_ordered}
                    onChange={(e) => {
                      const next = [...poItems]
                      next[idx].quantity_ordered = Number(e.target.value)
                      setPoItems(next)
                    }}
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Unit cost"
                    className="input col-span-3"
                    value={item.unit_cost}
                    onChange={(e) => {
                      const next = [...poItems]
                      next[idx].unit_cost = e.target.value
                      setPoItems(next)
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))}
                    disabled={poItems.length === 1}
                    className="col-span-1 text-red-500 disabled:opacity-30 flex justify-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input className="input" value={poNotes} onChange={(e) => setPoNotes(e.target.value)} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || !poSupplier || poItems.every((i) => !i.medicine)}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Draft PO'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receive Goods (GRN) Modal */}
      {receivingPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card p-6 w-full max-w-3xl space-y-4 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Receive Goods (GRN) — {receivingPo.po_number}</h2>
                <p className="text-xs text-slate-500">Creates batch inventory &amp; received stock movements atomically</p>
              </div>
              <button onClick={() => setReceivingPo(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>

            <div className="space-y-3">
              {grnRows.map((row, idx) => (
                <div key={row.item_id} className="p-3 rounded-lg border border-slate-200 grid sm:grid-cols-4 gap-3 items-end">
                  <div className="sm:col-span-4 font-medium text-sm text-slate-900">
                    {row.medicine_name} <span className="text-xs text-slate-500">(Remaining: {row.remaining})</span>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Qty Received</label>
                    <input
                      type="number"
                      min={0}
                      max={row.remaining}
                      className="input"
                      value={row.quantity_received}
                      onChange={(e) => {
                        const next = [...grnRows]
                        next[idx].quantity_received = Number(e.target.value)
                        setGrnRows(next)
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Batch Number *</label>
                    <input
                      className="input"
                      value={row.batch_number}
                      onChange={(e) => {
                        const next = [...grnRows]
                        next[idx].batch_number = e.target.value
                        setGrnRows(next)
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-600 mb-1">Expiry Date *</label>
                    <input
                      type="date"
                      className="input"
                      value={row.expiry_date}
                      onChange={(e) => {
                        const next = [...grnRows]
                        next[idx].expiry_date = e.target.value
                        setGrnRows(next)
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setReceivingPo(null)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => receiveMutation.mutate()}
                disabled={receiveMutation.isPending}
                className="btn-primary gap-2"
              >
                <PackageCheck className="h-4 w-4" />
                {receiveMutation.isPending ? 'Receiving...' : 'Confirm & Add to Inventory'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
