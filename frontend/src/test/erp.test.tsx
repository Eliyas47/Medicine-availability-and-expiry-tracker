import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LandingPage } from '@/pages/public/LandingPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { formatCurrency, getBatchStatusLabel, toTitleCase } from '@/utils'

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}))

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Utility helpers', () => {
  it('formats ETB currency cleanly', () => {
    expect(formatCurrency(1250)).toContain('1,250.00')
    expect(formatCurrency(null)).toBe('—')
  })

  it('maps batch status labels and title cases roles', () => {
    expect(getBatchStatusLabel('expiring_soon')).toBe('Expiring Soon')
    expect(toTitleCase('pharmacy_admin')).toBe('Pharmacy Admin')
  })
})

describe('LandingPage', () => {
  it('renders platform hero and navigation CTAs', () => {
    renderWithProviders(<LandingPage />)
    expect(screen.getByText(/Medicine Inventory/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Search Medicine Availability/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Register Your Pharmacy/i })).toBeInTheDocument()
  })
})

describe('LoginPage', () => {
  it('renders demo account quick-fill buttons and fills credentials', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LoginPage />)
    const sysBtn = screen.getByRole('button', { name: /System Admin/i })
    await user.click(sysBtn)
    expect((screen.getByLabelText(/Email address/i) as HTMLInputElement).value).toBe('admin@medtracker.et')
  })
})
