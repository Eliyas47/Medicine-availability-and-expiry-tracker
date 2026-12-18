import apiClient from './client'
import type { Expense, ExpenseCategory, FinanceSummary, PaginatedResponse, PaginationParams } from '@/types'

const financeService = {
  listExpenses: (params?: PaginationParams & {
    category?: ExpenseCategory | ''
    search?: string
    date_from?: string
    date_to?: string
    pharmacy?: string
  }) => apiClient.get<PaginatedResponse<Expense>>('/finance/expenses/', { params }),

  createExpense: (data: {
    pharmacy?: string
    category: ExpenseCategory
    title: string
    amount: string
    expense_date: string
    reference_number?: string
    vendor_name?: string
    notes?: string
  }) => apiClient.post<Expense>('/finance/expenses/', data),

  deleteExpense: (id: string) =>
    apiClient.delete(`/finance/expenses/${id}/`),

  getSummary: (params?: { days?: number; pharmacy?: string }) =>
    apiClient.get<FinanceSummary>('/finance/summary/', { params }),
}

export default financeService
