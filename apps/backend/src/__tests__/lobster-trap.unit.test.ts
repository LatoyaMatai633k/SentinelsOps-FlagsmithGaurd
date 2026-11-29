import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectWithLobsterTrap } from '../services/lobster-trap.adapter'

const nativeFetch = globalThis.fetch

describe('Lobster Trap adapter', () => {
  afterEach(() => {
    globalThis.fetch = nativeFetch
    vi.restoreAllMocks()
    delete process.env.LOBSTER_TRAP_KEY
    delete process.env.LOBSTER_TRAP_MODEL
  })

  it('returns null and skips the request when not configured', async () => {
    delete process.env.LOBSTER_TRAP_KEY
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as typeof fetch

    await expect(inspectWithLobsterTrap('test prompt')).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses a configurable inspection model', async () => {
    process.env.LOBSTER_TRAP_KEY = 'https://lobster.example'
    process.env.LOBSTER_TRAP_MODEL = 'inspection-model'
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) =>
      new Response('{}', { status: 200 }))
    globalThis.fetch = fetchMock as typeof fetch

    await inspectWithLobsterTrap('test prompt')
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    const body = JSON.parse(String(init.body))
    expect(body.model).toBe('inspection-model')
  })
})
