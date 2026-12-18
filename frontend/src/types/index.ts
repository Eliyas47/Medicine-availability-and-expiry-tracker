// ============================================================
// Core TypeScript types for the Medicine Tracker application
// ============================================================

// ---- Enums ----

export type UserRole = 'system_admin' | 'pharmacy_admin' | 'inventory_staff'

export type BatchStatus = 'active' | 'low_stock' | 'expiring_soon' | 'expired' | 'depleted'

export type MovementType =
  | 'received'
  | 'sold'
  | 'dispensed'
  | 'adjustment'
  | 'expired_removal'
  | 'correction'
  | 'returned'
  | 'transfer_in'
  | 'transfer_out'

export type DosageForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'injection'
  | 'cream'
  | 'drops'
  | 'suppository'
  | 'patch'
  | 'inhaler'
  | 'other'

export type AuditAction = 'create' | 'update' | 'delete' | 'login' | 'logout'

// ---- User / Auth ----

export interface User {
  id: string
  email: string
  full_name: string
  phone: string
  role: UserRole
  pharmacy?: Pick<Pharmacy, 'id' | 'name'> | null
  is_active: boolean
  is_staff?: boolean
  date_joined: string
  last_login: string | null
}

export interface AuthTokens {
  access: string
  refresh: string
}

export interface LoginResponse extends AuthTokens {
  user: User
}

// ---- Pharmacy ----

export interface Pharmacy {
  id: string
  name: string
  license_number: string
  address: string
  city: string
  region: string
  phone: string
  email: string
  latitude: number | null
  longitude: number | null
  operating_hours: Record<string, string> | null
  is_active: boolean
  expiry_warning_days: number
  stale_stock_days: number
  created_at: string
  updated_at: string
}

export interface PharmacyMembership {
  id: string
  user: Pick<User, 'id' | 'email' | 'full_name' | 'role'>
  pharmacy: Pick<Pharmacy, 'id' | 'name'>
  role: 'pharmacy_admin' | 'inventory_staff'
  is_active: boolean
  created_at: string
}

// ---- Medicine ----

export interface Category {
  id: string
  name: string
  description: string
  is_active: boolean
  created_at: string
}

export interface Medicine {
  id: string
  generic_name: string
  brand_name: string
  strength: string
  dosage_form: DosageForm
  category: Category | null
  description: string
  unit_of_measure: string
  requires_prescription: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

// ---- Inventory ----

export interface Batch {
  id: string
  pharmacy: Pick<Pharmacy, 'id' | 'name'>
  medicine: Pick<Medicine, 'id' | 'generic_name' | 'brand_name' | 'strength' | 'dosage_form'>
  batch_number: string
  quantity: number
  received_date: string
  expiry_date: string
  supplier: string
  unit_cost: string | null
  status: BatchStatus
  days_until_expiry: number
  notes: string
  created_by: Pick<User, 'id' | 'full_name'> | null
  created_at: string
  updated_at: string
}

export interface StockMovement {
  id: string
  pharmacy: string
  pharmacy_name: string
  medicine: string
  medicine_name: string
  batch: string | null
  batch_number: string | null
  movement_type: MovementType
  movement_type_display?: string
  quantity: number
  unit_price: string | null
  reference_number: string
  notes: string
  performed_by: string | null
  performed_by_name: string | null
  is_approved: boolean
  approved_by: string | null
  approved_by_name: string | null
  approved_at: string | null
  created_at: string
}

// ---- Dashboard ----

export interface PharmacyDashboardStats {
  pharmacy: Pick<Pharmacy, 'id' | 'name'>
  stats: {
    total_medicines: number
    total_batches: number
    active_batches: number
    expired_batches: number
    expiring_soon_batches: number
    low_stock_items: number
    depleted_items: number
    total_usable_stock_value: string
  }
  expiry_breakdown: {
    this_week: number
    this_month: number
    within_warning_window: number
  }
  stock_by_category: Array<{
    category: string
    usable_quantity: number
    batch_count: number
  }>
  recent_movements: StockMovement[]
}

export interface SystemDashboardStats {
  total_pharmacies: number
  inactive_pharmacies: number
  total_medicines: number
  total_categories: number
  total_users: number
  inactive_users: number
  total_batches: number
  system_low_stock: number
  system_expired: number
  system_expiring_soon: number
  total_network_stock_value: string
  total_network_revenue_30d: string
  pending_corrections: number
  pending_purchase_orders: number
  pending_transfers: number
  pharmacy_breakdown: Array<{
    id: string
    name: string
    city: string
    is_active: boolean
    active_batches: number
    expiring_soon: number
    expired: number
    low_stock: number
    stock_value: string
    revenue_30d: string
  }>
  revenue_trend: Array<{ date: string; revenue: number }>
  recent_audit_logs: AuditLog[]
}

export interface AlertsFeedResponse {
  total_alerts: number
  counts: {
    expired: number
    expiring: number
    low_stock: number
    pending_corrections: number
    pending_pos: number
    pending_transfers: number
  }
  alerts: Array<{
    id: string
    severity: 'critical' | 'warning' | 'info'
    title: string
    description: string
    to: string
  }>
}

export interface InventorySummaryItem {
  pharmacy_id: string
  pharmacy_name: string
  medicine_id: string
  generic_name: string
  brand_name: string
  strength: string
  dosage_form: DosageForm
  category_name: string
  requires_prescription: boolean
  usable_quantity: number
  expired_quantity: number
  batch_count: number
  earliest_expiry: string | null
  minimum_threshold: number
  is_low_stock: boolean
  stock_value: string
}

export interface PharmacyMedicine {
  id: string
  pharmacy: string
  medicine: string
  medicine_name: string
  medicine_strength: string
  minimum_stock_threshold: number
  is_tracked: boolean
  created_at: string
}

// ---- ERP: Procurement ----

export type POStatus = 'draft' | 'submitted' | 'approved' | 'partially_received' | 'received' | 'cancelled'

export interface Supplier {
  id: string
  pharmacy: string | null
  pharmacy_name: string
  name: string
  code: string
  contact_person: string
  phone: string
  email: string
  address: string
  city: string
  tax_id: string
  payment_terms: string
  lead_time_days: number
  rating: string
  notes: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface PurchaseOrderItem {
  id: string
  medicine: string
  medicine_name: string
  medicine_strength: string
  medicine_dosage_form: string
  quantity_ordered: number
  quantity_received: number
  unit_cost: string
  line_total: string
  notes: string
}

export interface PurchaseOrder {
  id: string
  po_number: string
  pharmacy: string
  pharmacy_name: string
  supplier: string
  supplier_name: string
  supplier_code: string
  status: POStatus
  order_date: string
  expected_delivery_date: string | null
  received_date: string | null
  tax_amount: string
  discount_amount: string
  subtotal: string
  total_amount: string
  notes: string
  items: PurchaseOrderItem[]
  created_by: string | null
  created_by_name: string | null
  approved_by: string | null
  approved_by_name: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

// ---- ERP: Sales & POS ----

export type SaleType = 'retail_sale' | 'prescription_dispense' | 'wholesale'
export type PaymentMethod = 'cash' | 'telebirr' | 'cbe_birr' | 'card' | 'bank_transfer' | 'credit'
export type PaymentStatus = 'paid' | 'pending' | 'refunded'

export interface Customer {
  id: string
  pharmacy: string
  pharmacy_name: string
  full_name: string
  phone: string
  email: string
  address: string
  date_of_birth: string | null
  allergies: string
  notes: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface SaleInvoiceItem {
  id: string
  medicine: string
  medicine_name: string
  medicine_strength: string
  batch: string
  batch_number: string
  quantity: number
  unit_price: string
  line_total: string
}

export interface SaleInvoice {
  id: string
  invoice_number: string
  pharmacy: string
  pharmacy_name: string
  customer: string | null
  customer_name: string
  sale_type: SaleType
  prescription_number: string
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  subtotal: string
  discount_amount: string
  tax_amount: string
  total_amount: string
  notes: string
  items: SaleInvoiceItem[]
  created_by: string | null
  created_by_name: string | null
  created_at: string
  updated_at: string
}

// ---- ERP: Transfers ----

export type TransferStatus = 'requested' | 'in_transit' | 'completed' | 'rejected' | 'cancelled'

export interface StockTransferItem {
  id: string
  medicine: string
  medicine_name: string
  medicine_strength: string
  source_batch: string
  source_batch_number: string
  destination_batch: string | null
  destination_batch_number: string | null
  expiry_date: string
  quantity: number
}

export interface StockTransfer {
  id: string
  transfer_number: string
  from_pharmacy: string
  from_pharmacy_name: string
  to_pharmacy: string
  to_pharmacy_name: string
  status: TransferStatus
  notes: string
  items: StockTransferItem[]
  requested_by: string | null
  requested_by_name: string | null
  approved_by: string | null
  approved_by_name: string | null
  completed_by: string | null
  completed_by_name: string | null
  requested_at: string
  dispatched_at: string | null
  completed_at: string | null
}

// ---- ERP: Finance ----

export type ExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'salaries'
  | 'supplies'
  | 'procurement'
  | 'maintenance'
  | 'expired_writeoff'
  | 'marketing'
  | 'other'

export interface Expense {
  id: string
  pharmacy: string
  pharmacy_name: string
  category: ExpenseCategory
  category_display: string
  title: string
  amount: string
  expense_date: string
  reference_number: string
  vendor_name: string
  notes: string
  recorded_by: string | null
  recorded_by_name: string | null
  is_approved: boolean
  created_at: string
  updated_at: string
}

export interface FinanceSummary {
  period_days: number
  gross_revenue: string
  cogs: string
  gross_profit: string
  operating_expenses: string
  net_profit: string
  total_discounts: string
  total_tax: string
  invoice_count: number
  procurement_spend: string
  usable_inventory_value: string
  expired_stock_loss_value: string
  expense_by_category: Array<{ category: string; total: string; count: number }>
  cashflow_trend: Array<{ date: string; revenue: number; expenses: number }>
}

// ---- Availability Search ----

export interface AvailabilityResult {
  pharmacy: Pick<Pharmacy, 'id' | 'name' | 'address' | 'city' | 'phone'>
  medicine: Pick<Medicine, 'id' | 'generic_name' | 'brand_name' | 'strength' | 'dosage_form' | 'requires_prescription'>
  usable_quantity: number
  last_confirmed_at: string | null
  is_stale: boolean
}

// ---- Audit ----

export interface AuditLog {
  id: number
  user: Pick<User, 'id' | 'full_name'> | null
  user_email: string
  action: AuditAction
  model_name: string
  object_id: string
  object_repr: string
  changes: Record<string, [unknown, unknown]> | null
  ip_address: string | null
  created_at: string
}

// ---- System Config ----

export interface SystemConfig {
  expiry_warning_days: number
  stale_stock_days: number
  low_stock_default_threshold: number
  updated_at: string
}

// ---- Pagination ----

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  total_pages: number
  current_page: number
  results: T[]
}

// ---- API Error ----

export interface ApiError {
  error: {
    code: string
    message: string
    details?: Record<string, string[]>
  }
}

// ---- Query Params ----

export interface PaginationParams {
  page?: number
  page_size?: number
}

export interface BatchFilters extends PaginationParams {
  medicine?: string
  status?: BatchStatus
  expiry_before?: string
  expiry_after?: string
  search?: string
  ordering?: string
}

export interface MovementFilters extends PaginationParams {
  medicine?: string
  movement_type?: MovementType
  date_from?: string
  date_to?: string
  batch?: string
}

export interface AvailabilitySearchParams {
  medicine: string
  city?: string
  region?: string
}
