import apiClient from './client'
import type {
  Pharmacy,
  PharmacyMembership,
  PharmacyMedicine,
  PaginatedResponse,
  PaginationParams,
} from '@/types'

const pharmacyService = {
  list: (params?: PaginationParams & { search?: string; city?: string; region?: string; is_active?: string }) =>
    apiClient.get<PaginatedResponse<Pharmacy>>('/pharmacies/', { params }),

  get: (id: string) =>
    apiClient.get<Pharmacy>(`/pharmacies/${id}/`),

  create: (data: Partial<Pharmacy>) =>
    apiClient.post<Pharmacy>('/pharmacies/', data),

  registerMine: (data: {
    name: string
    license_number: string
    address: string
    city: string
    region: string
    phone: string
    email?: string
  }) => apiClient.post<Pharmacy>('/pharmacies/register-mine/', data),

  update: (id: string, data: Partial<Pharmacy>) =>
    apiClient.patch<Pharmacy>(`/pharmacies/${id}/`, data),

  deactivate: (id: string) =>
    apiClient.delete(`/pharmacies/${id}/`),

  getMembers: (pharmacyId: string) =>
    apiClient.get<PharmacyMembership[]>(`/pharmacies/${pharmacyId}/members/`),

  addMember: (pharmacyId: string, data: { email: string; role: string }) =>
    apiClient.post<PharmacyMembership>(`/pharmacies/${pharmacyId}/members/add/`, data),

  removeMember: (pharmacyId: string, userId: string) =>
    apiClient.delete(`/pharmacies/${pharmacyId}/members/${userId}/`),

  listThresholds: (pharmacyId: string, params?: PaginationParams) =>
    apiClient.get<PaginatedResponse<PharmacyMedicine>>(`/pharmacies/${pharmacyId}/medicines/`, { params }),

  createThreshold: (pharmacyId: string, data: { medicine: string; minimum_stock_threshold: number; is_tracked?: boolean }) =>
    apiClient.post<PharmacyMedicine>(`/pharmacies/${pharmacyId}/medicines/`, data),

  updateThreshold: (pharmacyId: string, thresholdId: string, data: { minimum_stock_threshold: number; is_tracked?: boolean }) =>
    apiClient.patch<PharmacyMedicine>(`/pharmacies/${pharmacyId}/medicines/${thresholdId}/`, data),

  deleteThreshold: (pharmacyId: string, thresholdId: string) =>
    apiClient.delete(`/pharmacies/${pharmacyId}/medicines/${thresholdId}/`),
}

export default pharmacyService
