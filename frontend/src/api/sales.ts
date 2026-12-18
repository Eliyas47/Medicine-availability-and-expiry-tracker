import apiClient from './client'
import type {
  Customer,
  SaleInvoice,
  SaleType,
  PaymentMethod,
  PaymentStatus,
  PaginatedResponse,
  PaginationParams,
} from '@/types'

const salesService = {
  listCustomers: (params?: PaginationParams & { search?: string; is_active?: string }) =>
    apiClient.get<PaginatedResponse<Customer>>('/sales/customers/', { params }),

  createCustomer: (data: Partial<Customer>) =>
    apiClient.post<Customer>('/sales/customers/', data),

  updateCustomer: (id: string, data: Partial<Customer>) =>
    apiClient.patch<Customer>(`/sales/customers/${id}/`, data),

  listInvoices: (params?: PaginationParams & {
    sale_type?: SaleType | ''
    payment_method?: PaymentMethod | ''
    payment_status?: PaymentStatus | ''
    search?: string
    date_from?: string
    date_to?: string
    pharmacy?: string
  }) => apiClient.get<PaginatedResponse<SaleInvoice>>('/sales/invoices/', { params }),

  createInvoice: (data: {
    pharmacy?: string
    customer?: string | null
    customer_name?: string
    sale_type: SaleType
    prescription_number?: string
    payment_method: PaymentMethod
    payment_status?: 'paid' | 'pending'
    discount_amount?: string
    tax_amount?: string
    notes?: string
    items: Array<{ medicine: string; batch?: string | null; quantity: number; unit_price: string }>
  }) => apiClient.post<SaleInvoice>('/sales/invoices/', data),

  refundInvoice: (id: string) =>
    apiClient.post<SaleInvoice>(`/sales/invoices/${id}/refund/`),

  getSummary: (pharmacy?: string) =>
    apiClient.get<{
      today_revenue: string
      today_invoices: number
      month_revenue: string
      month_invoices: number
      by_payment_method: Array<{ method: string; total: string; count: number }>
    }>('/sales/invoices/summary/', { params: { pharmacy } }),
}

export default salesService
