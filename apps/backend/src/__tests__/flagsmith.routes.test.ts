import express from 'express'
import type { AddressInfo } from 'net'
import type { Server } from 'http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import flagsmithRoutes from '../routes/flagsmith.routes'
import { REQUIRED_FLAG_NAMES } from '../services/flagsmith.service'

const fetchMock = vi.fn<typeof fetch>()
const nativeFetch = globalThis.fetch.bind(globalThis)
let server: Server
let baseUrl: string

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function flagsForEnvironment(environmentId: string) {
  return {
    next: null,
    results: REQUIRED_FLAG_NAMES.map((name, index) => ({
      name,
      environment_feature_state: {
        enabled: environmentId === '200' && index % 2 === 0,
      },
    })),
  }
}

beforeEach(async () => {
  vi.stubEnv('FLAGSMITH_API_URL', 'http://localhost:8000/api/v1')
  vi.stubEnv('FLAGSMITH_API_TOKEN', 'route-test-token')
  vi.stubEnv('FLAGSMITH_PROJECT_ID', '42')
  vi.stubEnv('FLAGSMITH_DEVELOPMENT_ENVIRONMENT_ID', '200')
  vi.stubEnv('FLAGSMITH_PRODUCTION_ENVIRONMENT_ID', '300')

  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input))
    if (url.pathname === '/api/v1/projects/42/') {
      return jsonResponse({ id: 42, name: 'SentinelOPS ControlGuard' })
    }
    if (url.pathname === '/api/v1/projects/42/environments/') {
      return jsonResponse([
        { id: 200, name: 'Development', project: 42 },
        { id: 300, name: 'Production', project: 42 },
      ])
    }
    if (url.pathname === '/api/v1/projects/42/features/') {
      return jsonResponse(flagsForEnvironment(url.searchParams.get('environment') ?? ''))
    }
    return jsonResponse({ detail: 'not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)

  const app = express()
  app.use('/api/flagsmith', flagsmithRoutes)
  server = app.listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const address = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Flagsmith read-only API routes', () => {
  it('returns connection status without exposing environment client keys or management credentials', async () => {
    const response = await nativeFetch(`${baseUrl}/api/flagsmith/status`)
    const body = await response.json() as Record<string, unknown>

    expect(response.status).toBe(200)
    expect(body.connectionStatus).toBe('connected')
    expect(JSON.stringify(body)).not.toContain('route-test-token')
    expect(JSON.stringify(body)).not.toContain('api_key')
  })

  it('returns actual flags for a requested environment', async () => {
    const response = await nativeFetch(`${baseUrl}/api/flagsmith/environments/production`)
    const body = await response.json() as {
      environment: { name: string; flags: Array<{ enabled: boolean }> }
    }

    expect(response.status).toBe(200)
    expect(body.environment.name).toBe('Production')
    expect(body.environment.flags).toHaveLength(5)
    expect(body.environment.flags[0]?.enabled).toBe(false)
  })

  it('returns both environments together', async () => {
    const response = await nativeFetch(`${baseUrl}/api/flagsmith/environments`)
    const body = await response.json() as {
      environments: Array<{ name: string; flags: unknown[] }>
    }

    expect(response.status).toBe(200)
    expect(body.environments.map(({ name }) => name)).toEqual(['Development', 'Production'])
    expect(body.environments.every(({ flags }) => flags.length === 5)).toBe(true)
  })

  it('rejects unknown environments without contacting Flagsmith', async () => {
    const callsBefore = fetchMock.mock.calls.length
    const response = await nativeFetch(`${baseUrl}/api/flagsmith/environments/staging`)

    expect(response.status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(callsBefore)
  })

  it('returns a safe gateway error when Flagsmith rejects its management token', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('route-test-token invalid', { status: 403 }),
    )
    const response = await nativeFetch(`${baseUrl}/api/flagsmith/status`)
    const body = await response.json() as Record<string, unknown>

    expect(response.status).toBe(502)
    expect(body.connectionStatus).toBe('disconnected')
    expect(body.error).toBe('Flagsmith rejected the backend management credentials.')
    expect(JSON.stringify(body)).not.toContain('route-test-token')
  })
})
