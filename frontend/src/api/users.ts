import apiClient from './client'
import type { User, UserRole, PaginatedResponse, PaginationParams } from '@/types'

const userService = {
  list: (params?: PaginationParams & { role?: UserRole | ''; is_active?: string; search?: string }) =>
    apiClient.get<PaginatedResponse<User>>('/users/', { params }),

  get: (id: string) =>
    apiClient.get<User>(`/users/${id}/`),

  create: (data: {
    email: string
    full_name: string
    phone?: string
    role: UserRole
    password: string
    password_confirm: string
    pharmacy_id?: string | null
  }) => apiClient.post<User>('/users/', data),

  update: (id: string, data: Partial<Pick<User, 'full_name' | 'phone' | 'role' | 'is_active' | 'is_staff'>> & { pharmacy_id?: string | null }) =>
    apiClient.patch<User>(`/users/${id}/`, data),

  activate: (id: string) =>
    apiClient.post<{ message: string }>(`/users/${id}/activate/`),

  deactivate: (id: string) =>
    apiClient.post<{ message: string }>(`/users/${id}/deactivate/`),
}

export default userService
