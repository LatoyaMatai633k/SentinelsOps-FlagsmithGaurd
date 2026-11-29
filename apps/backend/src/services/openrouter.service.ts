export type OpenRouterConfiguration = {
  apiKey: string
  baseUrl: string
  model: string
  timeoutMs: number
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
  ) {
    super(message)
    this.name = 'OpenRouterError'
  }
}

export function getOpenRouterConfiguration(): OpenRouterConfiguration {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim()
  if (!apiKey) {
    throw new OpenRouterError('OpenRouter is not configured.')
  }

  const baseUrl = (process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1')
    .replace(/\/+$/, '')
  const model = process.env.OPENROUTER_MODEL?.trim() || 'openai/gpt-4o-mini'
  const timeoutValue = process.env.OPENROUTER_TIMEOUT_MS?.trim()
  const timeoutMs = timeoutValue ? Number(timeoutValue) : 30_000

  let parsedUrl: URL
  try {
    parsedUrl = new URL(baseUrl)
  } catch {
    throw new OpenRouterError('OpenRouter base URL is invalid.')
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
    throw new OpenRouterError('OpenRouter base URL is invalid.')
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120_000) {
    throw new OpenRouterError('OpenRouter timeout configuration is invalid.')
  }

  return { apiKey, baseUrl, model, timeoutMs }
}

export class OpenRouterService {
  async chat(prompt: string, systemPrompt?: string): Promise<string> {
    const config = getOpenRouterConfiguration()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs)

    try {
      const response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages: [
            ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
            { role: 'user', content: prompt },
          ],
          stream: false,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        throw new OpenRouterError(
          `OpenRouter request failed with status ${response.status}.`,
          response.status,
        )
      }

      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: unknown } }>
      }
      const content = payload.choices?.[0]?.message?.content
      if (typeof content !== 'string' || !content.trim()) {
        throw new OpenRouterError('OpenRouter returned an unexpected response.')
      }
      return content
    } catch (error) {
      if (error instanceof OpenRouterError) {
        throw error
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new OpenRouterError('OpenRouter request timed out.')
      }
      throw new OpenRouterError('OpenRouter request could not be completed.')
    } finally {
      clearTimeout(timeout)
    }
  }

}

export interface ProcurementAnalysis {
  suppliers: string[]
  suspicious_clauses: string[]
  compliance_risks: string[]
  anomaly_score: number
  summary: string
}

export class ProcurementAIService {
  private openRouter = new OpenRouterService()

  buildPrompt(documentText: string): string {
    return [
      'Analyze the following procurement document and return ONLY valid JSON.',
      '',
      '{',
      '  "suppliers": ["supplier names"],',
      '  "suspicious_clauses": ["suspicious clauses"],',
      '  "compliance_risks": ["compliance risks"],',
      '  "anomaly_score": 0,',
      '  "summary": "short summary"',
      '}',
      '',
      'Document:',
      documentText,
    ].join('\n')
  }

  async analyzeDocument(text: string): Promise<ProcurementAnalysis> {
    const raw = await this.openRouter.chat(this.buildPrompt(text))
    return this.parseResponse(raw)
  }

  parseResponse(raw: string): ProcurementAnalysis {
    const cleaned = raw
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim()

    try {
      const value = JSON.parse(cleaned) as unknown
      if (typeof value !== 'object' || value === null) {
        throw new Error('Response is not an object')
      }
      const record = value as Record<string, unknown>
      const suppliers = record.suppliers
      const suspiciousClauses = record.suspicious_clauses
      const complianceRisks = record.compliance_risks
      const anomalyScore = record.anomaly_score
      const summary = record.summary

      if (
        !Array.isArray(suppliers)
        || !suppliers.every((item) => typeof item === 'string')
        || !Array.isArray(suspiciousClauses)
        || !suspiciousClauses.every((item) => typeof item === 'string')
        || !Array.isArray(complianceRisks)
        || !complianceRisks.every((item) => typeof item === 'string')
        || typeof anomalyScore !== 'number'
        || !Number.isFinite(anomalyScore)
        || anomalyScore < 0
        || anomalyScore > 1
        || typeof summary !== 'string'
      ) {
        throw new Error('Response has invalid procurement fields')
      }

      return {
        suppliers,
        suspicious_clauses: suspiciousClauses,
        compliance_risks: complianceRisks,
        anomaly_score: anomalyScore,
        summary,
      }
    } catch {
      throw new Error('AI provider returned invalid JSON')
    }
  }
}

let procurementAIInstance: ProcurementAIService | null = null

export async function analyzeProcurementDocument(
  documentText: string,
): Promise<ProcurementAnalysis> {
  if (!procurementAIInstance) {
    procurementAIInstance = new ProcurementAIService()
  }
  return procurementAIInstance.analyzeDocument(documentText)
}
