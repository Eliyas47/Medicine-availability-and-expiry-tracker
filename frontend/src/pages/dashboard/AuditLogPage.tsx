import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ScrollText, RefreshCw, Eye, X } from 'lucide-react'
import auditService from '@/api/audit'
import { formatDateTime, cn } from '@/utils'
import type { AuditAction, AuditLog } from '@/types'

const ACTIONS: AuditAction[] = ['create', 'update', 'delete', 'login', 'logout']
const MODELS = [
  'Batch', 'StockMovement', 'PurchaseOrder', 'Supplier',
  'SaleInvoice', 'StockTransfer', 'Expense', 'Pharmacy', 'Medicine', 'User', 'SystemConfig',
]

function actionBadge(action: AuditAction) {
  switch (action) {
    case 'create': return 'bg-green-100 text-green-700'
    case 'update': return 'bg-blue-100 text-blue-700'
    case 'delete': return 'bg-red-100 text-red-700'
    case 'login': return 'bg-brand-100 text-brand-700'
    default: return 'bg-slate-100 text-slate-600'
  }
}

export function AuditLogPage() {
  const [action, setAction] = useState<AuditAction | ''>('')
  const [modelName, setModelName] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<AuditLog | null>(null)

  const { data: response, isLoading, refetch } = useQuery({
    queryKey: ['audit-logs', action, modelName, dateFrom, dateTo, page],
    queryFn: () => auditService.list({
      action: action || undefined,
      model_name: modelName || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      page,
    }),
    select: (r) => r.data,
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Immutable Audit Trail</h1>
          <p className="text-sm text-slate-500 mt-0.5">Append-only compliance ledger of every record creation, mutation, and deletion</p>
        </div>
        <button onClick={() => refetch()} className="btn-ghost gap-2 text-sm">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select className="input" value={action} onChange={(e) => { setAction(e.target.value as AuditAction | ''); setPage(1) }}>
          <option value="">All Actions</option>
          {ACTIONS.map((a) => <option key={a} value={a} className="capitalize">{a}</option>)}
        </select>
        <select className="input" value={modelName} onChange={(e) => { setModelName(e.target.value); setPage(1) }}>
          <option value="">All Models</option>
          {MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input type="date" className="input" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1) }} />
        <input type="date" className="input" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1) }} />
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !response?.results.length ? (
          <div className="text-center py-16 text-slate-400">
            <ScrollText className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-600">No audit log entries match your filters</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Model</th>
                <th>Object</th>
                <th>IP Address</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {response.results.map((log) => (
                <tr key={log.id}>
                  <td className="text-xs text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                  <td className="text-sm text-slate-700">{log.user_email}</td>
                  <td>
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full capitalize', actionBadge(log.action))}>
                      {log.action}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-slate-700">{log.model_name}</td>
                  <td className="text-sm text-slate-700 max-w-xs truncate">{log.object_repr || log.object_id}</td>
                  <td className="font-mono text-xs text-slate-500">{log.ip_address || '—'}</td>
                  <td>
                    <button onClick={() => setSelected(log)} className="btn-ghost p-1.5 text-brand-700">
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {response && response.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>Page {response.current_page} of {response.total_pages} ({response.count} events)</span>
          <div className="flex gap-2">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={!response.previous} className="btn-secondary px-3 py-1.5 text-xs">Previous</button>
            <button onClick={() => setPage((p) => p + 1)} disabled={!response.next} className="btn-secondary px-3 py-1.5 text-xs">Next</button>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Audit Event #{selected.id}</h2>
              <button onClick={() => setSelected(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-slate-500">Actor:</span> <span className="font-medium">{selected.user_email}</span></div>
              <div><span className="text-slate-500">Action:</span> <span className="font-medium capitalize">{selected.action}</span></div>
              <div><span className="text-slate-500">Model:</span> <span className="font-mono">{selected.model_name}</span></div>
              <div><span className="text-slate-500">IP:</span> <span className="font-mono">{selected.ip_address || '—'}</span></div>
              <div className="col-span-2"><span className="text-slate-500">Object ID:</span> <span className="font-mono text-xs">{selected.object_id}</span></div>
              <div className="col-span-2"><span className="text-slate-500">Summary:</span> {selected.object_repr}</div>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Recorded Changes</p>
              <pre className="bg-slate-900 text-slate-100 text-xs rounded-lg p-3 overflow-auto max-h-60">
                {selected.changes ? JSON.stringify(selected.changes, null, 2) : 'No field diff payload recorded.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
