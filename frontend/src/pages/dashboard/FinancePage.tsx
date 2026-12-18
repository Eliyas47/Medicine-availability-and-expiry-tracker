import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Wallet, Plus, Trash2, TrendingUp, TrendingDown, DollarSign, X } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import toast from 'react-hot-toast'
import financeService from '@/api/finance'
import pharmacyService from '@/api/pharmacies'
import { useAuth } from '@/features/auth/AuthContext'
import { formatCurrency, formatDate, getApiErrorMessage, toTitleCase } from '@/utils'
import type { ExpenseCategory } from '@/types'

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'rent', 'utilities', 'salaries', 'supplies', 'procurement',
  'maintenance', 'expired_writeoff', 'marketing', 'other',
]

export function FinancePage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isSystemAdmin = user?.role === 'system_admin'
  const isAdmin = user?.role === 'pharmacy_admin' || isSystemAdmin

  const [days, setDays] = useState(30)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    pharmacy: '',
    category: 'utilities' as ExpenseCategory,
    title: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    vendor_name: '',
    reference_number: '',
    notes: '',
  })

  const { data: summary, isLoading: loadingSummary } = useQuery({
    queryKey: ['finance-summary', days],
    queryFn: () => financeService.getSummary({ days }),
    select: (r) => r.data,
  })

  const { data: expensesRes, isLoading: loadingExpenses } = useQuery({
    queryKey: ['finance-expenses'],
    queryFn: () => financeService.listExpenses({ page_size: 50 }),
    select: (r) => r.data,
  })

  const { data: pharmacies } = useQuery({
    queryKey: ['pharmacies-dropdown'],
    queryFn: () => pharmacyService.list({ page_size: 100 }),
    select: (r) => r.data.results,
    enabled: modalOpen && isSystemAdmin,
  })

  const createMutation = useMutation({
    mutationFn: () => financeService.createExpense({
      ...form,
      pharmacy: isSystemAdmin ? form.pharmacy : undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] })
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] })
      toast.success('Expense recorded')
      setModalOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => financeService.deleteExpense(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] })
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] })
      toast.success('Expense deleted')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Finance &amp; Profit/Loss Ledger</h1>
          <p className="text-sm text-slate-500 mt-0.5">Revenue, COGS, operating expenses, inventory valuation, and expired stock write-offs</p>
        </div>
        <div className="flex gap-2">
          <select className="input w-36" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last 365 days</option>
          </select>
          <button onClick={() => setModalOpen(true)} className="btn-primary gap-2">
            <Plus className="h-4 w-4" /> Record Expense
          </button>
        </div>
      </div>

      {/* P&L KPIs */}
      {loadingSummary ? (
        <div className="flex items-center justify-center h-32"><div className="spinner h-8 w-8" /></div>
      ) : summary && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="card p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">Gross Revenue <TrendingUp className="h-4 w-4 text-brand-600" /></div>
              <p className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(summary.gross_revenue)}</p>
              <p className="text-xs text-slate-400 mt-0.5">{summary.invoice_count} invoices</p>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">COGS</div>
              <p className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(summary.cogs)}</p>
              <p className="text-xs text-slate-400 mt-0.5">Gross profit: {formatCurrency(summary.gross_profit)}</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">Operating Expenses <TrendingDown className="h-4 w-4 text-red-500" /></div>
              <p className="text-xl font-bold text-red-600 mt-1">{formatCurrency(summary.operating_expenses)}</p>
              <p className="text-xs text-slate-400 mt-0.5">PO Spend: {formatCurrency(summary.procurement_spend)}</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">Net Profit <DollarSign className="h-4 w-4 text-green-600" /></div>
              <p className={`text-xl font-bold mt-1 ${parseFloat(summary.net_profit) >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                {formatCurrency(summary.net_profit)}
              </p>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">Usable Stock Value</div>
              <p className="text-xl font-bold text-brand-700 mt-1">{formatCurrency(summary.usable_inventory_value)}</p>
              <p className="text-xs text-red-600 mt-0.5">Expired loss: {formatCurrency(summary.expired_stock_loss_value)}</p>
            </div>
          </div>

          {/* Cashflow Chart */}
          <div className="card p-5">
            <h2 className="font-semibold text-slate-900 mb-4">Revenue vs Operating Expenses</h2>
            {summary.cashflow_trend.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-sm text-slate-400">No financial transactions in selected period</div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={summary.cashflow_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="revenue" name="Revenue (ETB)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses (ETB)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </>
      )}

      {/* Expenses Ledger */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2 font-semibold text-slate-900">
          <Wallet className="h-4 w-4 text-brand-600" /> Expense Ledger
        </div>
        {loadingExpenses ? (
          <div className="flex items-center justify-center h-40"><div className="spinner h-7 w-7" /></div>
        ) : !expensesRes?.results.length ? (
          <div className="text-center py-12 text-slate-400 text-sm">No expenses recorded yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title</th>
                  <th>Category</th>
                  {isSystemAdmin && <th>Pharmacy</th>}
                  <th>Vendor / Ref</th>
                  <th>Amount</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {expensesRes.results.map((exp) => (
                  <tr key={exp.id}>
                    <td className="text-sm text-slate-500">{formatDate(exp.expense_date)}</td>
                    <td className="font-medium text-slate-900">{exp.title}</td>
                    <td>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {exp.category_display || toTitleCase(exp.category)}
                      </span>
                    </td>
                    {isSystemAdmin && <td className="text-sm text-slate-600">{exp.pharmacy_name}</td>}
                    <td className="text-xs text-slate-500">{exp.vendor_name || exp.reference_number || '—'}</td>
                    <td className="font-semibold text-red-600">{formatCurrency(exp.amount)}</td>
                    {isAdmin && (
                      <td>
                        <button
                          onClick={() => {
                            if (confirm(`Delete expense "${exp.title}"?`)) deleteMutation.mutate(exp.id)
                          }}
                          className="btn-ghost p-1.5 text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Record Operating Expense</h2>
              <button onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {isSystemAdmin && (
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy *</label>
                  <select className="input" value={form.pharmacy} onChange={(e) => setForm({ ...form, pharmacy: e.target.value })}>
                    <option value="">Select pharmacy...</option>
                    {pharmacies?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              )}
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
                <input className="input" placeholder="e.g. Monthly Rent" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{toTitleCase(c)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount (ETB) *</label>
                <input type="number" step="0.01" className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expense Date *</label>
                <input type="date" className="input" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendor / Payee</label>
                <input className="input" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={!form.title || !form.amount || createMutation.isPending}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Expense'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
