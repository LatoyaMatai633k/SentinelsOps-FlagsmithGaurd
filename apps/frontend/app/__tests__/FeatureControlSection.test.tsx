import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { FeatureControlSection } from '../components/FeatureControlSection'
import { getJson, type FlagsmithSnapshot } from '../lib/api'

vi.mock('../lib/api', () => ({
  getJson: vi.fn(),
}))

const mockGetJson = vi.mocked(getJson)

const snapshot: FlagsmithSnapshot = {
  connectionStatus: 'connected',
  project: { id: '42', name: 'SentinelOPS ControlGuard' },
  environments: [
    {
      key: 'development',
      id: '200',
      name: 'Development',
      flags: [
        { name: 'human_approval_required', enabled: true },
        { name: 'agent_autonomous_actions_enabled', enabled: false },
        { name: 'supplier_document_analysis', enabled: true },
        { name: 'procurement_risk_scoring', enabled: true },
        { name: 'supplier_recommendations', enabled: false },
      ],
    },
    {
      key: 'production',
      id: '300',
      name: 'Production',
      flags: [
        { name: 'human_approval_required', enabled: true },
        { name: 'agent_autonomous_actions_enabled', enabled: false },
        { name: 'supplier_document_analysis', enabled: false },
        { name: 'procurement_risk_scoring', enabled: true },
        { name: 'supplier_recommendations', enabled: true },
      ],
    },
  ],
  lastSyncedAt: '2026-11-27T14:00:00.000Z',
}

beforeEach(() => {
  mockGetJson.mockReset()
})

describe('FeatureControlSection', () => {
  it('shows a loading state while the live Flagsmith snapshot is pending', () => {
    mockGetJson.mockImplementation(() => new Promise(() => {}))
    render(<FeatureControlSection />)

    expect(screen.getByRole('status').textContent).toContain('Connecting to Flagsmith')
    expect(screen.getByText('Checking')).toBeDefined()
  })

  it('renders actual values from both environments after a successful response', async () => {
    mockGetJson.mockResolvedValue(snapshot)
    render(<FeatureControlSection />)

    expect(await screen.findByText('Connected')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Development' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Production' })).toBeDefined()
    expect(screen.getAllByText('human_approval_required')).toHaveLength(2)
    expect(screen.getAllByText('ON').length).toBeGreaterThan(0)
    expect(screen.getAllByText('OFF').length).toBeGreaterThan(0)
    expect(screen.getByText(/Last successful sync:/)).toBeDefined()
    expect(mockGetJson).toHaveBeenCalledWith('/api/flagsmith/environments')
  })

  it('shows a connection error without substituting mock feature values', async () => {
    mockGetJson.mockRejectedValue(new Error('backend unavailable'))
    render(<FeatureControlSection />)

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByText('Connection issue')).toBeDefined()
    expect(screen.queryByText('human_approval_required')).toBeNull()
    await waitFor(() => expect(mockGetJson).toHaveBeenCalledTimes(1))
  })
})
