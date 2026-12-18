import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Settings, Save, ExternalLink, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import inventoryService from '@/api/inventory'
import { formatDateTime, getApiErrorMessage } from '@/utils'

export function SettingsPage() {
  const queryClient = useQueryClient()
  const [expiryWarningDays, setExpiryWarningDays] = useState(90)
  const [staleStockDays, setStaleStockDays] = useState(30)
  const [lowStockDefault, setLowStockDefault] = useState(10)

  const { data: config, isLoading } = useQuery({
    queryKey: ['system-config'],
    queryFn: () => inventoryService.getSystemConfig(),
    select: (r) => r.data,
  })

  useEffect(() => {
    if (config) {
      setExpiryWarningDays(config.expiry_warning_days)
      setStaleStockDays(config.stale_stock_days)
      setLowStockDefault(config.low_stock_default_threshold)
    }
  }, [config])

  const saveMutation = useMutation({
    mutationFn: () => inventoryService.updateSystemConfig({
      expiry_warning_days: expiryWarningDays,
      stale_stock_days: staleStockDays,
      low_stock_default_threshold: lowStockDefault,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-config'] })
      toast.success('System configuration updated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  if (isLoading) {
    return <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">System Configuration</h1>
        <p className="text-sm text-slate-500 mt-0.5">Global ERP thresholds, public availability staleness rules, and developer tools</p>
      </div>

      <div className="card p-6 space-y-5">
        <div className="flex items-center gap-2 text-slate-800 font-semibold border-b border-slate-100 pb-3">
          <Settings className="h-5 w-5 text-brand-600" />
          Global Inventory &amp; Compliance Policies
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Expiry Warning Window (days)</label>
            <input
              type="number"
              min={1}
              className="input"
              value={expiryWarningDays}
              onChange={(e) => setExpiryWarningDays(Number(e.target.value))}
            />
            <p className="text-xs text-slate-400 mt-1">Default days before expiry to warn pharmacies.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Stale Stock Threshold (days)</label>
            <input
              type="number"
              min={1}
              className="input"
              value={staleStockDays}
              onChange={(e) => setStaleStockDays(Number(e.target.value))}
            />
            <p className="text-xs text-slate-400 mt-1">Flag public search results if unconfirmed beyond this.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Default Low-Stock Threshold</label>
            <input
              type="number"
              min={0}
              className="input"
              value={lowStockDefault}
              onChange={(e) => setLowStockDefault(Number(e.target.value))}
            />
            <p className="text-xs text-slate-400 mt-1">Baseline threshold for newly tracked medicines.</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <span className="text-xs text-slate-400">
            Last updated: {formatDateTime(config?.updated_at)}
          </span>
          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="btn-primary gap-2"
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {/* Admin Quick Links */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <ShieldCheck className="h-5 w-5 text-brand-600" />
          Platform Administration &amp; API Portals
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <a href="http://localhost:8000/admin/" target="_blank" rel="noreferrer" className="p-4 rounded-lg border border-slate-200 hover:border-brand-400 flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-slate-900">Django Admin</p>
              <p className="text-xs text-slate-500">Low-level DB console</p>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
          <a href="http://localhost:8000/api/docs/" target="_blank" rel="noreferrer" className="p-4 rounded-lg border border-slate-200 hover:border-brand-400 flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-slate-900">Swagger UI</p>
              <p className="text-xs text-slate-500">Interactive OpenAPI docs</p>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
          <a href="http://localhost:8000/api/redoc/" target="_blank" rel="noreferrer" className="p-4 rounded-lg border border-slate-200 hover:border-brand-400 flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-slate-900">ReDoc</p>
              <p className="text-xs text-slate-500">API specification</p>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
        </div>
      </div>
    </div>
  )
}
