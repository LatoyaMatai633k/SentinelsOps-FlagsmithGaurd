import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getFlagsmithEnvironmentSnapshot,
  getFlagsmithSnapshot,
  getFlagsmithStatus,
  REQUIRED_FLAG_NAMES,
  FlagsmithServiceError,
} from '../services/flagsmith.service'

const apiToken = 'test-management-token'
const fetchMock = vi.fn<typeof fetch>()
let featureNames = [...REQUIRED_FLAG_NAMES]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function featurePage(environmentId: string) {
  return {
    next: null,
    results: featureNames.map((name, index) => ({
      id: index + 1,
      name,
      environment_feature_state: {
        id: index + 100,
        enabled: environmentId === '9ihQ7CFFZRx78vRkbnh9c3' ? index % 2 === 0 : index % 2 !== 0,
      },
    })),
  }
}

beforeEach(() => {
  vi.stubEnv('FLAGSMITH_API_URL', 'http://localhost:8000/api/v1')
  vi.stubEnv('FLAGSMITH_API_TOKEN', apiToken)
  vi.stubEnv('FLAGSMITH_PROJECT_ID', '42')
  vi.stubEnv('FLAGSMITH_DEVELOPMENT_ENVIRONMENT_ID', '9ihQ7CFFZRx78vRkbnh9c3')
  vi.stubEnv('FLAGSMITH_PRODUCTION_ENVIRONMENT_ID', 'hFP2Zc3q2d2YUFBCrahFgC')
  featureNames = [...REQUIRED_FLAG_NAMES]

  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input))

    if (url.pathname === '/api/v1/projects/42/') {
      return jsonResponse({ id: 42, name: 'SentinelOPS ControlGuard' })
    }

    if (url.pathname === '/api/v1/projects/42/environments/') {
      return jsonResponse([
        { id: '9ihQ7CFFZRx78vRkbnh9c3', name: 'Development', project: 42, api_key: 'must-not-be-returned' },
        { id: 'hFP2Zc3q2d2YUFBCrahFgC', name: 'Production', project: 42, api_key: 'must-not-be-returned' },
      ])
    }

    if (url.pathname === '/api/v1/projects/42/features/') {
      return jsonResponse(featurePage(url.searchParams.get('environment') ?? ''))
    }

    return jsonResponse({ detail: 'not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Flagsmith management service', () => {
  it('connects to the configured project and returns safe environment metadata', async () => {
    const result = await getFlagsmithStatus()

    expect(result.connectionStatus).toBe('connected')
    expect(result.project).toEqual({ id: '42', name: 'SentinelOPS ControlGuard' })
    expect(result.environments.map(({ name }) => name)).toEqual(['Development', 'Production'])
    expect(JSON.stringify(result)).not.toContain(apiToken)
    expect(JSON.stringify(result)).not.toContain('must-not-be-returned')
    expect(fetchMock.mock.calls.every(([, options]) => options?.method === 'GET')).toBe(true)
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      accept: 'application/json',
      authorization: `Api-Key ${apiToken}`,
    })
  })

  it('retrieves actual values for both configured environments', async () => {
    const result = await getFlagsmithSnapshot()

    expect(result.environments).toHaveLength(2)
    expect(result.environments[0]?.flags).toHaveLength(5)
    expect(result.environments[0]?.flags[0]).toEqual({
      name: 'human_approval_required',
      enabled: true,
    })
    expect(result.environments[1]?.flags[0]).toEqual({
      name: 'human_approval_required',
      enabled: false,
    })
    expect(result.lastSyncedAt).toBeTruthy()
  })

  it('selects the configured Production environment ID when retrieving one environment', async () => {
    await getFlagsmithEnvironmentSnapshot('production')

    const featureRequest = fetchMock.mock.calls
      .map(([input]) => new URL(String(input)))
      .find((url) => url.pathname.endsWith('/features/'))

    expect(featureRequest?.searchParams.get('environment')).toBe('hFP2Zc3q2d2YUFBCrahFgC')
  })

  it('fails safely when a required flag is missing', async () => {
    featureNames = featureNames.filter((name) => name !== 'supplier_recommendations')

    await expect(getFlagsmithSnapshot()).rejects.toMatchObject({
      code: 'missing_flags',
      statusCode: 502,
    })
  })

  it('maps rejected management credentials to a safe error', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(`rejected ${apiToken}`, { status: 401 }),
    )

    await expect(getFlagsmithStatus()).rejects.toMatchObject({
      code: 'unauthorized',
      statusCode: 502,
      message: 'Flagsmith rejected the backend management credentials.',
    })
  })

  it('maps an unavailable server without exposing the underlying error', async () => {
    fetchMock.mockRejectedValueOnce(new Error(`request failed with ${apiToken}`))

    let caught: unknown
    try {
      await getFlagsmithStatus()
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(FlagsmithServiceError)
    expect(caught).toMatchObject({
      code: 'unavailable',
      statusCode: 503,
      message: 'Flagsmith is unavailable. Check the server and try again.',
    })
    expect(String(caught)).not.toContain(apiToken)
  })

  it('does not silently use values when the environment state is absent', async () => {
    fetchMock.mockImplementationOnce(async () =>
      jsonResponse({ id: 42, name: 'SentinelOPS ControlGuard' }),
    )
    fetchMock.mockImplementationOnce(async () =>
      jsonResponse([
        { id: '9ihQ7CFFZRx78vRkbnh9c3', name: 'Development', project: 42 },
        { id: 'hFP2Zc3q2d2YUFBCrahFgC', name: 'Production', project: 42 },
      ]),
    )
    fetchMock.mockImplementationOnce(async (input) => {
      const url = new URL(String(input))
      return jsonResponse({
        next: null,
        results: featureNames.map((name) => ({
          name,
          environment_feature_state: name === 'supplier_document_analysis'
            ? null
            : { enabled: true },
        })),
      })
    })

    await expect(getFlagsmithEnvironmentSnapshot('development')).rejects.toMatchObject({
      code: 'missing_flags',
    })
  })
})
