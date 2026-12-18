import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import authService from '@/api/auth'
import { formatDate, getApiErrorMessage, toTitleCase } from '@/utils'
import { Loader2, User, Lock, Building2, Mail, Phone, Calendar } from 'lucide-react'
import toast from 'react-hot-toast'
import { useState } from 'react'

const profileSchema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional(),
})

const passwordSchema = z.object({
  current_password: z.string().min(1, 'Required'),
  new_password: z.string().min(8, 'At least 8 characters')
    .regex(/[A-Za-z]/, 'Must contain a letter')
    .regex(/\d/, 'Must contain a number'),
  new_password_confirm: z.string(),
}).refine((d) => d.new_password === d.new_password_confirm, {
  message: "Passwords don't match",
  path: ['new_password_confirm'],
})

type ProfileForm = z.infer<typeof profileSchema>
type PasswordForm = z.infer<typeof passwordSchema>

function getInitials(name?: string) {
  if (!name) return 'U'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

export function UserProfilePage() {
  const { user, refreshUser } = useAuth()
  const [section, setSection] = useState<'profile' | 'password'>('profile')

  const { register: rProfile, handleSubmit: hsProfile, formState: { errors: eProfile } } =
    useForm<ProfileForm>({
      resolver: zodResolver(profileSchema),
      defaultValues: { full_name: user?.full_name ?? '', phone: user?.phone ?? '' },
    })

  const { register: rPwd, handleSubmit: hsPwd, reset: resetPwd, formState: { errors: ePwd } } =
    useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) })

  const profileMutation = useMutation({
    mutationFn: (d: ProfileForm) => authService.updateProfile(d),
    onSuccess: async () => { await refreshUser(); toast.success('Profile updated') },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  const passwordMutation = useMutation({
    mutationFn: (d: PasswordForm) => authService.changePassword(d),
    onSuccess: () => { resetPwd(); toast.success('Password updated') },
    onError: (e) => toast.error(getApiErrorMessage(e)),
  })

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Account &amp; Security</h1>
        <p className="text-sm text-slate-500 mt-0.5">Manage your personal details and password</p>
      </div>

      <div className="grid md:grid-cols-12 gap-6 items-start">
        {/* Left: Summary card */}
        <div className="md:col-span-4 card p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-slate-800 text-white flex items-center justify-center text-base font-semibold">
              {getInitials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 truncate">{user?.full_name}</p>
              <p className="text-xs text-slate-500">{user?.role ? toTitleCase(user.role) : ''}</p>
            </div>
          </div>

          <dl className="border-t border-slate-100 pt-3 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <Mail className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span className="truncate">{user?.email}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Phone className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span>{user?.phone || 'No phone added'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Building2 className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span>{user?.pharmacy?.name ?? 'All Pharmacies / Unassigned'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span>Joined {formatDate(user?.date_joined)}</span>
            </div>
          </dl>
        </div>

        {/* Right: Forms */}
        <div className="md:col-span-8 card overflow-hidden">
          <div className="flex border-b border-slate-200 px-5">
            {(['profile', 'password'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSection(s)}
                className={`px-3 py-3 text-sm font-medium border-b-2 -mb-px flex items-center gap-2 mr-4 ${
                  section === s ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {s === 'profile' ? <User className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {s === 'profile' ? 'Personal Details' : 'Password'}
              </button>
            ))}
          </div>

          <div className="p-5">
            {section === 'profile' ? (
              <form key="profile-form" onSubmit={hsProfile((d) => profileMutation.mutate(d))} className="space-y-4">
                <div>
                  <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                  <input id="profile-email" type="email" className="input bg-slate-50 text-slate-500" value={user?.email ?? ''} disabled />
                  <p className="text-xs text-slate-400 mt-1">Email is managed by your administrator.</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
                    <input id="profile-name" type="text" className="input" {...rProfile('full_name')} />
                    {eProfile.full_name && <p className="mt-1 text-xs text-red-600">{eProfile.full_name.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
                    <input id="profile-phone" type="tel" className="input" placeholder="+251911000000" {...rProfile('phone')} />
                  </div>
                </div>
                <div className="pt-2">
                  <button type="submit" disabled={profileMutation.isPending} className="btn-primary gap-2">
                    {profileMutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <form key="password-form" onSubmit={hsPwd((d) => passwordMutation.mutate(d))} className="space-y-4 max-w-md">
                <div>
                  <label htmlFor="current-password" className="block text-sm font-medium text-slate-700 mb-1">Current Password *</label>
                  <input id="current-password" type="password" autoComplete="current-password" className="input" {...rPwd('current_password')} />
                  {ePwd.current_password && <p className="mt-1 text-xs text-red-600">{ePwd.current_password.message}</p>}
                </div>
                <div>
                  <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 mb-1">New Password *</label>
                  <input id="new-password" type="password" autoComplete="new-password" className="input" {...rPwd('new_password')} />
                  {ePwd.new_password && <p className="mt-1 text-xs text-red-600">{ePwd.new_password.message}</p>}
                </div>
                <div>
                  <label htmlFor="confirm-new-password" className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password *</label>
                  <input id="confirm-new-password" type="password" autoComplete="new-password" className="input" {...rPwd('new_password_confirm')} />
                  {ePwd.new_password_confirm && <p className="mt-1 text-xs text-red-600">{ePwd.new_password_confirm.message}</p>}
                </div>
                <div className="pt-2">
                  <button type="submit" disabled={passwordMutation.isPending} className="btn-primary gap-2">
                    {passwordMutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Updating…</> : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
