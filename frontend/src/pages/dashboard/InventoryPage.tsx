import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Package, Search, RefreshCw, Plus, AlertTriangle,
  SlidersHorizontal, ShoppingCart, Layers,
} from 'lucide-react'
import toast from 'react-hot-toast'
import inventoryService from '@/api/inventory'
import medicineService from '@/api/medicines'
import pharmacyService from '@/api/pharmacies'
import { useAuth } from '@/features/auth/AuthContext'
import { formatCurrency, formatDate, getApiErrorMessage, getExpiryColor, cn } from '@/utils'
import type { InventorySummaryItem } from '@/types'

export function InventoryPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [thresholdItem, setThresholdItem] = useState<InventorySummaryItem | null>(null)
  const [thresholdValue, setThresholdValue] = useState<number>(10)

  const canManageThreshold = user?.role === 'pharmacy_admin' || user?.role === 'system_admin'

  const { data: categories } = useQuery({
    queryKey: ['categories-all'],
    queryFn: () => medicineService.listCategories({ page_size: 100 }),
    select: (r) => r.data.results,
  })

  const { data: summary, isLoading, refetch } = useQuery({
    queryKey: ['inventory-summary', search, category],
    queryFn: () => inventoryService.getInventorySummary({
      search: search || undefined,
      category: category || undefined,
    }),
    select: (r) => r.data.results,
  })

  const thresholdMutation = useMutation({
    mutationFn: async () => {
      if (!thresholdItem) return
      const existing = await pharmacyService.listThresholds(thresholdItem.pharmacy_id, { page_size: 200 })
      const match = existing.data.results.find((pm) => pm.medicine === thresholdItem.medicine_id)
      if (match) {
        return pharmacyService.updateThreshold(thresholdItem.pharmacy_id, match.id, {
          minimum_stock_threshold: thresholdValue,
          is_tracked: true,
        })
      }
      return pharmacyService.createThreshold(thresholdItem.pharmacy_id, {
        medicine: thresholdItem.medicine_id,
        minimum_stock_threshold: thresholdValue,
        is_tracked: true,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-summary'] })
      queryClient.invalidateQueries({ queryKey: ['low-stock'] })
      toast.success('Minimum stock threshold updated')
      setThresholdItem(null)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const rows = (summary ?? []).filter((item) => !lowStockOnly || item.is_low_stock)
  const totalUsableUnits = rows.reduce((acc, r) => acc + r.usable_quantity, 0)
  const totalValue = rows.reduce((acc, r) => acc + parseFloat(r.stock_value || '0'), 0)
  const lowCount = rows.filter((r) => r.is_low_stock).length

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory Matrix</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Consolidated medicine-level stock, FEFO earliest expiry, valuation, and reorder thresholds
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/dashboard/pos" className="btn-secondary gap-2">
            <ShoppingCart className="h-4 w-4" /> POS Dispense
          </Link>
          <Link to="/dashboard/batches/new" className="btn-primary gap-2">
            <Plus className="h-4 w-4" /> Receive Batch
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-slate-500 font-medium">Tracked SKUs</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{rows.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 font-medium">Usable Units</p>
          <p className="text-2xl font-bold text-brand-700 mt-1">{totalUsableUnits.toLocaleString()}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 font-medium">Stock Valuation</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(totalValue)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500 font-medium">Low-Stock SKUs</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{lowCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search generic or brand name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input md:w-52"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All Categories</option>
          {categories?.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-700 px-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
          />
          Low stock only
        </label>
        <button onClick={() => refetch()} className="btn-ghost gap-2 text-sm">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {/* Matrix table */}
      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <Package className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-600">No inventory items match your filters</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Medicine</th>
                {user?.role === 'system_admin' && <th>Pharmacy</th>}
                <th>Category</th>
                <th>Usable Qty</th>
                <th>Batches</th>
                <th>Earliest Expiry</th>
                <th>Min Threshold</th>
                <th>Stock Value</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => {
                const daysLeft = item.earliest_expiry
                  ? Math.ceil((new Date(item.earliest_expiry).getTime() - Date.now()) / 86400000)
                  : null
                return (
                  <tr key={`${item.pharmacy_id}-${item.medicine_id}`}>
                    <td>
                      <div className="font-medium text-slate-900 flex items-center gap-2">
                        {item.generic_name}
                        {item.requires_prescription && (
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">Rx</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {item.brand_name ? `${item.brand_name} · ` : ''}{item.strength} · {item.dosage_form}
                      </div>
                    </td>
                    {user?.role === 'system_admin' && (
                      <td className="text-sm text-slate-600">{item.pharmacy_name}</td>
                    )}
                    <td className="text-sm text-slate-500">{item.category_name}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className={cn('font-semibold', item.is_low_stock ? 'text-orange-600' : 'text-slate-900')}>
                          {item.usable_quantity}
                        </span>
                        {item.is_low_stock && (
                          <span className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-700">
                            <AlertTriangle className="h-3 w-3" /> Low
                          </span>
                        )}
                      </div>
                      {item.expired_quantity > 0 && (
                        <div className="text-xs text-red-600">{item.expired_quantity} expired</div>
                      )}
                    </td>
                    <td>
                      <Link
                        to={`/dashboard/batches?search=${encodeURIComponent(item.generic_name)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                      >
                        <Layers className="h-3.5 w-3.5" /> {item.batch_count}
                      </Link>
                    </td>
                    <td>
                      {item.earliest_expiry ? (
                        <span className={cn('text-sm', daysLeft !== null ? getExpiryColor(daysLeft) : 'text-slate-600')}>
                          {formatDate(item.earliest_expiry)}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="text-sm text-slate-600">
                      {item.minimum_threshold > 0 ? item.minimum_threshold : <span className="text-slate-400">Not set</span>}
                    </td>
                    <td className="text-sm font-medium text-slate-800">{formatCurrency(item.stock_value)}</td>
                    <td>
                      {canManageThreshold && (
                        <button
                          onClick={() => {
                            setThresholdItem(item)
                            setThresholdValue(item.minimum_threshold || 10)
                          }}
                          className="btn-ghost px-2.5 py-1 text-xs gap-1 text-brand-700"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" /> Threshold
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Threshold Modal */}
      {thresholdItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Set Minimum Stock Threshold</h2>
            <p className="text-sm text-slate-500">
              {thresholdItem.generic_name} ({thresholdItem.strength}) — {thresholdItem.pharmacy_name}
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Minimum Threshold (units)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={thresholdValue}
                onChange={(e) => setThresholdValue(Number(e.target.value))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setThresholdItem(null)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => thresholdMutation.mutate()}
                disabled={thresholdMutation.isPending}
                className="btn-primary"
              >
                {thresholdMutation.isPending ? 'Saving...' : 'Save Threshold'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
