import apiClient from './client'
import type { StockTransfer, PaginatedResponse, PaginationParams } from '@/types'

const transfersService = {
  list: (params?: PaginationParams & { status?: string; search?: string }) =>
    apiClient.get<PaginatedResponse<StockTransfer>>('/transfers/', { params }),

  create: (data: {
    from_pharmacy: string
    to_pharmacy: string
    notes?: string
    items: Array<{ source_batch: string; quantity: number }>
  }) => apiClient.post<StockTransfer>('/transfers/', data),

  dispatch: (id: string) =>
    apiClient.post<StockTransfer>(`/transfers/${id}/dispatch/`),

  complete: (id: string) =>
    apiClient.post<StockTransfer>(`/transfers/${id}/complete/`),

  reject: (id: string) =>
    apiClient.post<StockTransfer>(`/transfers/${id}/reject/`),

  cancel: (id: string) =>
    apiClient.post<StockTransfer>(`/transfers/${id}/cancel/`),
}

export default transfersService
