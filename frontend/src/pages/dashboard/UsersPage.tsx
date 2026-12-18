import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Users, Plus, Search, Shield, UserCheck, UserX,
  Building2, Pencil, Trash2, X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import userService from '@/api/users'
import pharmacyService from '@/api/pharmacies'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDate, getApiErrorMessage, toTitleCase, cn } from '@/utils'
import type { User, UserRole } from '@/types'

function roleBadgeClass(role: UserRole) {
  if (role === 'system_admin') return 'bg-purple-100 text-purple-700'
  if (role === 'pharmacy_admin') return 'bg-brand-100 text-brand-700'
  return 'bg-slate-100 text-slate-700'
}

export function UsersPage() {
  const { user: currentUser } = useAuth()
  const isSystemAdmin = currentUser?.role === 'system_admin'

  if (isSystemAdmin) {
    return <SystemUsersAdminView currentUserId={currentUser?.id ?? ''} />
  }
  return <PharmacyStaffView pharmacyId={currentUser?.pharmacy?.id ?? ''} pharmacyName={currentUser?.pharmacy?.name ?? 'Your Pharmacy'} />
}

function SystemUsersAdminView({ currentUserId }: { currentUserId: string }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('')
  const [activeFilter, setActiveFilter] = useState('')
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [createForm, setCreateForm] = useState({
    email: '', full_name: '', phone: '', role: 'pharmacy_admin' as UserRole,
    password: '', password_confirm: '', pharmacy_id: '',
  })
  const [editForm, setEditForm] = useState({
    full_name: '', phone: '', role: 'inventory_staff' as UserRole, pharmacy_id: '',
  })

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['admin-users', search, roleFilter, activeFilter, page],
    queryFn: () => userService.list({
      search: search || undefined,
      role: roleFilter || undefined,
      is_active: activeFilter || undefined,
      page,
    }),
    select: (r) => r.data,
  })

  const { data: pharmaciesRes } = useQuery({
    queryKey: ['pharmacies-dropdown'],
    queryFn: () => pharmacyService.list({ page_size: 200 }),
    select: (r) => r.data.results,
  })

  const createMutation = useMutation({
    mutationFn: () => userService.create({
      ...createForm,
      pharmacy_id: createForm.role === 'system_admin' ? null : (createForm.pharmacy_id || null),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('User created successfully')
      setCreateOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const updateMutation = useMutation({
    mutationFn: () => userService.update(editingUser!.id, {
      full_name: editForm.full_name,
      phone: editForm.phone,
      role: editForm.role,
      pharmacy_id: editForm.role === 'system_admin' ? null : (editForm.pharmacy_id || null),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('User updated')
      setEditingUser(null)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, activate }: { id: string; activate: boolean }) =>
      activate ? userService.activate(id) : userService.deactivate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('Account status updated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">User &amp; Role Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage platform accounts, RBAC roles, and pharmacy assignments</p>
        </div>
        <button
          onClick={() => {
            setCreateForm({ email: '', full_name: '', phone: '', role: 'pharmacy_admin', password: '', password_confirm: '', pharmacy_id: '' })
            setCreateOpen(true)
          }}
          className="btn-primary gap-2"
        >
          <Plus className="h-4 w-4" /> Create User
        </button>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <select className="input sm:w-48" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value as UserRole | ''); setPage(1) }}>
          <option value="">All Roles</option>
          <option value="system_admin">System Admin</option>
          <option value="pharmacy_admin">Pharmacy Admin</option>
          <option value="inventory_staff">Inventory Staff</option>
        </select>
        <select className="input sm:w-40" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value); setPage(1) }}>
          <option value="">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !usersRes?.results.length ? (
          <div className="text-center py-16 text-slate-400">No users found</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Assigned Pharmacy</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {usersRes.results.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="font-medium text-slate-900">{u.full_name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td>
                    <span className={cn('text-xs font-medium px-2.5 py-0.5 rounded-full', roleBadgeClass(u.role))}>
                      {toTitleCase(u.role)}
                    </span>
                  </td>
                  <td className="text-sm text-slate-600">
                    {u.pharmacy ? (
                      <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5 text-slate-400" /> {u.pharmacy.name}</span>
                    ) : '—'}
                  </td>
                  <td>
                    <span className={cn(
                      'text-xs font-medium px-2 py-0.5 rounded-full',
                      u.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700',
                    )}>
                      {u.is_active ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="text-sm text-slate-500">{formatDate(u.date_joined)}</td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingUser(u)
                          setEditForm({
                            full_name: u.full_name,
                            phone: u.phone || '',
                            role: u.role,
                            pharmacy_id: u.pharmacy?.id || '',
                          })
                        }}
                        className="btn-ghost p-1.5 text-slate-600"
                        title="Edit user"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {u.id !== currentUserId && (
                        <button
                          onClick={() => toggleActiveMutation.mutate({ id: u.id, activate: !u.is_active })}
                          className={cn('btn-ghost p-1.5', u.is_active ? 'text-red-600' : 'text-green-600')}
                          title={u.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {u.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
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

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Create New User</h2>
              <button onClick={() => setCreateOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input className="input" value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input type="email" className="input" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input className="input" value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
                <select className="input" value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}>
                  <option value="inventory_staff">Inventory Staff</option>
                  <option value="pharmacy_admin">Pharmacy Admin</option>
                  <option value="system_admin">System Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Assign Pharmacy</label>
                <select
                  className="input"
                  disabled={createForm.role === 'system_admin'}
                  value={createForm.pharmacy_id}
                  onChange={(e) => setCreateForm({ ...createForm, pharmacy_id: e.target.value })}
                >
                  <option value="">None</option>
                  {pharmaciesRes?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password *</label>
                <input type="password" className="input" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password *</label>
                <input type="password" className="input" value={createForm.password_confirm} onChange={(e) => setCreateForm({ ...createForm, password_confirm: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
              <button onClick={() => createMutation.mutate()} disabled={createMutation.isPending} className="btn-primary">
                {createMutation.isPending ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Edit User — {editingUser.email}</h2>
              <button onClick={() => setEditingUser(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input className="input" value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input className="input" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select className="input" value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}>
                  <option value="inventory_staff">Inventory Staff</option>
                  <option value="pharmacy_admin">Pharmacy Admin</option>
                  <option value="system_admin">System Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Pharmacy</label>
                <select
                  className="input"
                  disabled={editForm.role === 'system_admin'}
                  value={editForm.pharmacy_id}
                  onChange={(e) => setEditForm({ ...editForm, pharmacy_id: e.target.value })}
                >
                  <option value="">None</option>
                  {pharmaciesRes?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingUser(null)} className="btn-secondary">Cancel</button>
              <button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending} className="btn-primary">
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function PharmacyStaffView({ pharmacyId, pharmacyName }: { pharmacyId: string; pharmacyName: string }) {
  const queryClient = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'inventory_staff' | 'pharmacy_admin'>('inventory_staff')

  const { data: members, isLoading } = useQuery({
    queryKey: ['pharmacy-members', pharmacyId],
    queryFn: () => pharmacyService.getMembers(pharmacyId),
    select: (r) => r.data,
    enabled: !!pharmacyId,
  })

  const addMutation = useMutation({
    mutationFn: () => pharmacyService.addMember(pharmacyId, { email, role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pharmacy-members', pharmacyId] })
      toast.success('Staff member added')
      setEmail('')
      setAddOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const removeMutation = useMutation({
    mutationFn: (userId: string) => pharmacyService.removeMember(pharmacyId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pharmacy-members', pharmacyId] })
      toast.success('Member removed')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Pharmacy Staff — {pharmacyName}</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage staff access and permissions for your pharmacy</p>
        </div>
        <button onClick={() => setAddOpen(true)} disabled={!pharmacyId} className="btn-primary gap-2">
          <Plus className="h-4 w-4" /> Add Staff Member
        </button>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
        ) : !members?.length ? (
          <div className="text-center py-16 text-slate-400">
            <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
            <p>No active staff members found.</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Added</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="font-medium text-slate-900">{m.user.full_name}</td>
                  <td className="text-slate-600">{m.user.email}</td>
                  <td>
                    <span className={cn('inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full', roleBadgeClass(m.role))}>
                      <Shield className="h-3 w-3" /> {toTitleCase(m.role)}
                    </span>
                  </td>
                  <td className="text-sm text-slate-500">{formatDate(m.created_at)}</td>
                  <td>
                    <button
                      onClick={() => {
                        if (confirm(`Remove ${m.user.full_name} from ${pharmacyName}?`)) {
                          removeMutation.mutate(m.user.id)
                        }
                      }}
                      className="btn-ghost p-1.5 text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Add Member by Email</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registered User Email *</label>
              <input type="email" className="input" placeholder="staff@pharmacy.et" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
              <select className="input" value={role} onChange={(e) => setRole(e.target.value as 'inventory_staff' | 'pharmacy_admin')}>
                <option value="inventory_staff">Inventory Staff</option>
                <option value="pharmacy_admin">Pharmacy Admin</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAddOpen(false)} className="btn-secondary">Cancel</button>
              <button onClick={() => addMutation.mutate()} disabled={!email || addMutation.isPending} className="btn-primary">
                {addMutation.isPending ? 'Adding...' : 'Add Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
