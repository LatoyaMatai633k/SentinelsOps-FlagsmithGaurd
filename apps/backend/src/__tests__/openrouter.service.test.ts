import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpenRouterService, ProcurementAIService } from '../services/openrouter.service'

const nativeFetch = globalThis.fetch

describe('OpenRouterService', () => {
  afterEach(() => {
    globalThis.fetch = nativeFetch
    vi.restoreAllMocks()
    delete process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_BASE_URL
    delete process.env.OPENROUTER_MODEL
  })

  it('uses the configured chat completions endpoint and model', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_BASE_URL = 'https://openrouter.example/api/v1'
    process.env.OPENROUTER_MODEL = 'test/model'
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ choices: [{ message: { content: 'provider response' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ))
    globalThis.fetch = fetchMock as typeof fetch

    await expect(new OpenRouterService().chat('hello')).resolves.toBe('provider response')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://openrouter.example/api/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-key',
        }),
      }),
    )
  })

  it('returns a safe provider error for unauthorized responses', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 401 })) as typeof fetch

    await expect(new OpenRouterService().chat('hello')).rejects.toMatchObject({
      statusCode: 401,
    })
  })

  it('rejects missing API key configuration', async () => {
    delete process.env.OPENROUTER_API_KEY
    await expect(new OpenRouterService().chat('hello')).rejects.toThrow('OpenRouter is not configured')
  })

  it('rejects unexpected chat completions responses', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    globalThis.fetch = vi.fn(async () => new Response(
      JSON.stringify({ choices: [] }),
      { status: 200 },
    )) as typeof fetch

    await expect(new OpenRouterService().chat('hello')).rejects.toThrow(
      'OpenRouter returned an unexpected response',
    )
  })
})

describe('ProcurementAIService', () => {
  it('buildPrompt wraps document text in a structured prompt', () => {
    const prompt = new ProcurementAIService().buildPrompt('test document')
    expect(prompt).toContain('test document')
    expect(prompt).toContain('suppliers')
    expect(prompt).toContain('anomaly_score')
  })

  it('validates structured procurement JSON', () => {
    const service = new ProcurementAIService()
    const result = service.parseResponse(JSON.stringify({
      suppliers: ['A Corp'],
      suspicious_clauses: [],
      compliance_risks: [],
      anomaly_score: 0,
      summary: 'Clean document',
    }))
    expect(result.suppliers).toEqual(['A Corp'])
  })

  it('rejects malformed structured procurement JSON', () => {
    const service = new ProcurementAIService()
    expect(() => service.parseResponse('not json')).toThrow('AI provider returned invalid JSON')
  })
})
