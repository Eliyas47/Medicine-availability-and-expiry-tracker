import apiClient from './client'
import type { Supplier, PurchaseOrder, PaginatedResponse, PaginationParams } from '@/types'

const procurementService = {
  listSuppliers: (params?: PaginationParams & { search?: string; is_active?: string; city?: string }) =>
    apiClient.get<PaginatedResponse<Supplier>>('/procurement/suppliers/', { params }),

  createSupplier: (data: Partial<Supplier>) =>
    apiClient.post<Supplier>('/procurement/suppliers/', data),

  updateSupplier: (id: string, data: Partial<Supplier>) =>
    apiClient.patch<Supplier>(`/procurement/suppliers/${id}/`, data),

  deactivateSupplier: (id: string) =>
    apiClient.delete(`/procurement/suppliers/${id}/`),

  listOrders: (params?: PaginationParams & { status?: string; supplier?: string; search?: string; pharmacy?: string }) =>
    apiClient.get<PaginatedResponse<PurchaseOrder>>('/procurement/purchase-orders/', { params }),

  createOrder: (data: {
    pharmacy?: string
    supplier: string
    order_date?: string
    expected_delivery_date?: string | null
    tax_amount?: string
    discount_amount?: string
    notes?: string
    items: Array<{ medicine: string; quantity_ordered: number; unit_cost: string; notes?: string }>
  }) => apiClient.post<PurchaseOrder>('/procurement/purchase-orders/', data),

  submitOrder: (id: string) =>
    apiClient.post<PurchaseOrder>(`/procurement/purchase-orders/${id}/submit/`),

  approveOrder: (id: string) =>
    apiClient.post<PurchaseOrder>(`/procurement/purchase-orders/${id}/approve/`),

  cancelOrder: (id: string) =>
    apiClient.post<PurchaseOrder>(`/procurement/purchase-orders/${id}/cancel/`),

  receiveOrder: (id: string, items: Array<{
    item_id: string
    quantity_received: number
    batch_number: string
    expiry_date: string
    unit_cost?: string
    notes?: string
  }>) => apiClient.post<{ purchase_order: PurchaseOrder; batches_created: number }>(
    `/procurement/purchase-orders/${id}/receive/`,
    { items },
  ),

  suggestReorder: (pharmacy?: string) =>
    apiClient.get<{
      count: number
      results: Array<{
        pharmacy_id: string
        pharmacy_name: string
        medicine_id: string
        medicine_name: string
        strength: string
        usable_quantity: number
        minimum_threshold: number
        suggested_order_qty: number
      }>
    }>('/procurement/purchase-orders/suggest-reorder/', { params: { pharmacy } }),
}

export default procurementService
