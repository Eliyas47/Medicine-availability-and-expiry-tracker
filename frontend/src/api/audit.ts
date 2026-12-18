import apiClient from './client'
import type { AuditLog, AuditAction, PaginatedResponse, PaginationParams } from '@/types'

const auditService = {
  list: (params?: PaginationParams & {
    action?: AuditAction | ''
    model_name?: string
    user?: string
    date_from?: string
    date_to?: string
    ordering?: string
  }) => apiClient.get<PaginatedResponse<AuditLog>>('/audit/', { params }),

  get: (id: number) => apiClient.get<AuditLog>(`/audit/${id}/`),
}

export default auditService
