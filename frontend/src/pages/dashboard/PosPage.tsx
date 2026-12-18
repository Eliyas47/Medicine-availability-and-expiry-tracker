import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ShoppingCart, Search, Plus, Trash2, Receipt,
  RotateCcw, Printer, UserPlus, X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import inventoryService from '@/api/inventory'
import salesService from '@/api/sales'
import pharmacyService from '@/api/pharmacies'
import { useAuth } from '@/features/auth/AuthContext'
import { formatCurrency, formatDateTime, getApiErrorMessage, cn } from '@/utils'
import type { PaymentMethod, SaleInvoice, SaleType } from '@/types'

interface CartItem {
  medicine_id: string
  generic_name: string
  strength: string
  available: number
  quantity: number
  unit_price: string
}

export function PosPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isSystemAdmin = user?.role === 'system_admin'
  const isAdmin = user?.role === 'pharmacy_admin' || isSystemAdmin

  const [tab, setTab] = useState<'terminal' | 'invoices' | 'customers'>('terminal')
  const [search, setSearch] = useState('')
  const [selectedPharmacy, setSelectedPharmacy] = useState(user?.pharmacy?.id ?? '')
  const [cart, setCart] = useState<CartItem[]>([])
  const [customerId, setCustomerId] = useState('')
  const [customerName, setCustomerName] = useState('Walk-in Customer')
  const [saleType, setSaleType] = useState<SaleType>('retail_sale')
  const [prescriptionNo, setPrescriptionNo] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [discount, setDiscount] = useState('0.00')
  const [tax, setTax] = useState('0.00')
  const [receiptInvoice, setReceiptInvoice] = useState<SaleInvoice | null>(null)

  // Quick customer modal
  const [custModal, setCustModal] = useState(false)
  const [custForm, setCustForm] = useState({ full_name: '', phone: '', allergies: '' })

  const { data: pharmacies } = useQuery({
    queryKey: ['pharmacies-dropdown'],
    queryFn: () => pharmacyService.list({ page_size: 100 }),
    select: (r) => r.data.results,
    enabled: isSystemAdmin,
  })

  const activePharmacyId = isSystemAdmin ? selectedPharmacy : (user?.pharmacy?.id ?? '')

  const { data: stockSummary } = useQuery({
    queryKey: ['pos-stock', search, activePharmacyId],
    queryFn: () => inventoryService.getInventorySummary({
      search: search || undefined,
      pharmacy: activePharmacyId || undefined,
    }),
    select: (r) => r.data.results.filter((i) => i.usable_quantity > 0),
  })

  const { data: customers } = useQuery({
    queryKey: ['customers', activePharmacyId],
    queryFn: () => salesService.listCustomers({ page_size: 100 }),
    select: (r) => r.data.results,
  })

  const { data: salesSummary } = useQuery({
    queryKey: ['sales-summary', activePharmacyId],
    queryFn: () => salesService.getSummary(activePharmacyId || undefined),
    select: (r) => r.data,
  })

  const { data: invoicesRes, isLoading: loadingInvoices } = useQuery({
    queryKey: ['sale-invoices', activePharmacyId],
    queryFn: () => salesService.listInvoices({ pharmacy: activePharmacyId || undefined, page_size: 50 }),
    select: (r) => r.data,
    enabled: tab === 'invoices',
  })

  const addToCart = (item: NonNullable<typeof stockSummary>[number]) => {
    const existing = cart.find((c) => c.medicine_id === item.medicine_id)
    if (existing) {
      if (existing.quantity + 1 > item.usable_quantity) {
        toast.error(`Only ${item.usable_quantity} units available`)
        return
      }
      setCart(cart.map((c) => c.medicine_id === item.medicine_id ? { ...c, quantity: c.quantity + 1 } : c))
    } else {
      setCart([
        ...cart,
        {
          medicine_id: item.medicine_id,
          generic_name: item.generic_name,
          strength: item.strength,
          available: item.usable_quantity,
          quantity: 1,
          unit_price: '10.00',
        },
      ])
    }
  }

  const subtotal = cart.reduce((acc, c) => acc + c.quantity * parseFloat(c.unit_price || '0'), 0)
  const total = Math.max(0, subtotal - parseFloat(discount || '0') + parseFloat(tax || '0'))

  const checkoutMutation = useMutation({
    mutationFn: () => salesService.createInvoice({
      pharmacy: isSystemAdmin ? activePharmacyId : undefined,
      customer: customerId || null,
      customer_name: customerId ? undefined : customerName,
      sale_type: saleType,
      prescription_number: prescriptionNo,
      payment_method: paymentMethod,
      payment_status: 'paid',
      discount_amount: discount || '0.00',
      tax_amount: tax || '0.00',
      items: cart.map((c) => ({
        medicine: c.medicine_id,
        quantity: c.quantity,
        unit_price: c.unit_price,
      })),
    }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['pos-stock'] })
      queryClient.invalidateQueries({ queryKey: ['sale-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['sales-summary'] })
      queryClient.invalidateQueries({ queryKey: ['batches'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(`Invoice ${res.data.invoice_number} completed (FEFO allocated)`)
      setCart([])
      setPrescriptionNo('')
      setReceiptInvoice(res.data)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const refundMutation = useMutation({
    mutationFn: (id: string) => salesService.refundInvoice(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sale-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['pos-stock'] })
      queryClient.invalidateQueries({ queryKey: ['sales-summary'] })
      toast.success('Invoice refunded and stock restored')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const createCustomerMutation = useMutation({
    mutationFn: () => salesService.createCustomer({
      ...custForm,
      pharmacy: activePharmacyId || undefined,
    } as never),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      setCustomerId(res.data.id)
      toast.success('Customer registered')
      setCustModal(false)
      setCustForm({ full_name: '', phone: '', allergies: '' })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">POS &amp; Prescription Dispensing</h1>
          <p className="text-sm text-slate-500 mt-0.5">FEFO automatic batch allocation, patient registry, and instant invoicing</p>
        </div>
        {isSystemAdmin && (
          <select
            className="input sm:w-64"
            value={selectedPharmacy}
            onChange={(e) => { setSelectedPharmacy(e.target.value); setCart([]) }}
          >
            <option value="">Select Pharmacy for POS...</option>
            {pharmacies?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>

      {/* KPI bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-slate-500">Today&apos;s Revenue</p>
          <p className="text-2xl font-bold text-brand-700 mt-1">{formatCurrency(salesSummary?.today_revenue ?? 0)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Today&apos;s Invoices</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{salesSummary?.today_invoices ?? 0}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">30-Day Revenue</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(salesSummary?.month_revenue ?? 0)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">30-Day Invoices</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{salesSummary?.month_invoices ?? 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        {[
          { id: 'terminal', label: 'POS Terminal' },
          { id: 'invoices', label: 'Invoice History' },
          { id: 'customers', label: `Patients & Customers (${customers?.length ?? 0})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 -mb-px',
              tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'terminal' && (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Medicine picker */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                className="input pl-9"
                placeholder="Search medicine to dispense..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
              {stockSummary?.map((item) => (
                <button
                  key={`${item.pharmacy_id}-${item.medicine_id}`}
                  onClick={() => addToCart(item)}
                  className="card p-3.5 text-left hover:border-brand-500 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{item.generic_name}</p>
                    <p className="text-xs text-slate-500">{item.strength} · {item.dosage_form}</p>
                    <p className="text-xs text-brand-700 font-medium mt-1">{item.usable_quantity} usable (FEFO)</p>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0">
                    <Plus className="h-4 w-4" />
                  </div>
                </button>
              ))}
              {!stockSummary?.length && (
                <div className="sm:col-span-2 card p-8 text-center text-slate-400">
                  No usable stock available {isSystemAdmin && !activePharmacyId ? '— select a pharmacy above' : ''}
                </div>
              )}
            </div>
          </div>

          {/* Checkout panel */}
          <div className="lg:col-span-5 card p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ShoppingCart className="h-5 w-5 text-brand-600" /> Current Order ({cart.length})
              </div>
              <button onClick={() => setCustModal(true)} className="text-xs text-brand-700 font-medium flex items-center gap-1 hover:underline">
                <UserPlus className="h-3.5 w-3.5" /> New Patient
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Customer</label>
                <select
                  className="input text-xs"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">Walk-in Customer</option>
                  {customers?.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>)}
                </select>
              </div>
              {!customerId && (
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Walk-in Name</label>
                  <input className="input text-xs" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-600 mb-1">Sale Type</label>
                <select className="input text-xs" value={saleType} onChange={(e) => setSaleType(e.target.value as SaleType)}>
                  <option value="retail_sale">Retail Sale</option>
                  <option value="prescription_dispense">Prescription Dispense</option>
                  <option value="wholesale">Wholesale</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Payment Method</label>
                <select className="input text-xs" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                  <option value="cash">Cash</option>
                  <option value="telebirr">Telebirr</option>
                  <option value="cbe_birr">CBE Birr</option>
                  <option value="card">Card / POS</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit">Credit</option>
                </select>
              </div>
              {saleType === 'prescription_dispense' && (
                <div className="col-span-2">
                  <label className="block text-xs text-slate-600 mb-1">Prescription Reference #</label>
                  <input className="input text-xs" placeholder="RX-..." value={prescriptionNo} onChange={(e) => setPrescriptionNo(e.target.value)} />
                </div>
              )}
            </div>

            {/* Cart items */}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  Click medicines on the left to add them to the order
                </div>
              ) : cart.map((item) => (
                <div key={item.medicine_id} className="p-2.5 rounded-lg bg-slate-50 flex items-center gap-2 text-xs">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-900 truncate">{item.generic_name}</p>
                    <p className="text-slate-400">{item.strength} (max {item.available})</p>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={item.available}
                    className="input h-8 w-16 text-xs px-2"
                    value={item.quantity}
                    onChange={(e) => setCart(cart.map((c) => c.medicine_id === item.medicine_id ? { ...c, quantity: Number(e.target.value) } : c))}
                  />
                  <input
                    type="number"
                    step="0.01"
                    className="input h-8 w-20 text-xs px-2"
                    value={item.unit_price}
                    onChange={(e) => setCart(cart.map((c) => c.medicine_id === item.medicine_id ? { ...c, unit_price: e.target.value } : c))}
                  />
                  <button onClick={() => setCart(cart.filter((c) => c.medicine_id !== item.medicine_id))} className="text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="border-t border-slate-200 pt-3 space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-500">Discount (ETB)</label>
                  <input type="number" step="0.01" className="input h-8 text-xs" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Tax / VAT (ETB)</label>
                  <input type="number" step="0.01" className="input h-8 text-xs" value={tax} onChange={(e) => setTax(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total Due</span>
                <span className="text-brand-700">{formatCurrency(total)}</span>
              </div>
            </div>

            <button
              onClick={() => checkoutMutation.mutate()}
              disabled={cart.length === 0 || checkoutMutation.isPending || (isSystemAdmin && !activePharmacyId)}
              className="btn-primary w-full gap-2"
            >
              <Receipt className="h-4 w-4" />
              {checkoutMutation.isPending ? 'Processing...' : 'Complete Sale & Allocate FEFO'}
            </button>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="table-container">
          {loadingInvoices ? (
            <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
          ) : !invoicesRes?.results.length ? (
            <div className="text-center py-16 text-slate-400">No invoices recorded yet</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoicesRes.results.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-mono text-xs font-semibold text-slate-800">{inv.invoice_number}</td>
                    <td className="text-xs text-slate-500">{formatDateTime(inv.created_at)}</td>
                    <td className="font-medium text-slate-800">{inv.customer_name}</td>
                    <td className="capitalize text-xs">{inv.sale_type.replace('_', ' ')}</td>
                    <td className="capitalize text-xs">{inv.payment_method.replace('_', ' ')}</td>
                    <td className="font-semibold text-slate-900">{formatCurrency(inv.total_amount)}</td>
                    <td>
                      <span className={cn(
                        'text-xs font-medium px-2 py-0.5 rounded-full capitalize',
                        inv.payment_status === 'paid' ? 'bg-green-100 text-green-700' :
                        inv.payment_status === 'refunded' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700',
                      )}>
                        {inv.payment_status}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <button onClick={() => setReceiptInvoice(inv)} className="btn-ghost p-1.5 text-slate-600" title="View Receipt">
                          <Printer className="h-4 w-4" />
                        </button>
                        {isAdmin && inv.payment_status !== 'refunded' && (
                          <button
                            onClick={() => {
                              if (confirm(`Refund ${inv.invoice_number} and restore stock?`)) refundMutation.mutate(inv.id)
                            }}
                            className="btn-ghost p-1.5 text-red-600"
                            title="Refund"
                          >
                            <RotateCcw className="h-4 w-4" />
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
      )}

      {tab === 'customers' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={() => setCustModal(true)} className="btn-primary gap-2">
              <UserPlus className="h-4 w-4" /> Add Customer / Patient
            </button>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Allergies / Notes</th>
                  <th>Pharmacy</th>
                </tr>
              </thead>
              <tbody>
                {customers?.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium text-slate-900">{c.full_name}</td>
                    <td>{c.phone}</td>
                    <td className="text-sm text-red-600">{c.allergies || 'None recorded'}</td>
                    <td className="text-sm text-slate-500">{c.pharmacy_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-bold text-slate-900">{receiptInvoice.pharmacy_name}</h2>
                <p className="text-xs font-mono text-slate-500">{receiptInvoice.invoice_number}</p>
              </div>
              <button onClick={() => setReceiptInvoice(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <div>Customer: <strong>{receiptInvoice.customer_name}</strong></div>
              <div>Date: {formatDateTime(receiptInvoice.created_at)}</div>
              <div>Payment: <span className="uppercase">{receiptInvoice.payment_method.replace('_', ' ')}</span></div>
              {receiptInvoice.prescription_number && <div>Rx #: {receiptInvoice.prescription_number}</div>}
            </div>
            <div className="border-t border-b border-dashed border-slate-200 py-3 space-y-2 text-sm">
              {receiptInvoice.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <div>
                    <div className="font-medium text-slate-800">{it.medicine_name} ({it.medicine_strength})</div>
                    <div className="text-xs text-slate-400">Batch {it.batch_number} · {it.quantity} x {formatCurrency(it.unit_price)}</div>
                  </div>
                  <div className="font-medium">{formatCurrency(it.line_total)}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900">
              <span>Total</span>
              <span>{formatCurrency(receiptInvoice.total_amount)}</span>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => window.print()} className="btn-secondary gap-2"><Printer className="h-4 w-4" /> Print</button>
              <button onClick={() => setReceiptInvoice(null)} className="btn-primary">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* New Customer Modal */}
      {custModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Register Patient / Customer</h2>
              <button onClick={() => setCustModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input className="input" value={custForm.full_name} onChange={(e) => setCustForm({ ...custForm, full_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
                <input className="input" value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Known Allergies</label>
                <input className="input" placeholder="e.g. Penicillin" value={custForm.allergies} onChange={(e) => setCustForm({ ...custForm, allergies: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCustModal(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => createCustomerMutation.mutate()}
                disabled={!custForm.full_name || !custForm.phone || createCustomerMutation.isPending}
                className="btn-primary"
              >
                Save Patient
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
