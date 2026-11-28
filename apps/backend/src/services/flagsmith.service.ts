import {
  FlagsmithConfigurationError,
  getFlagsmithConfiguration,
  type FlagsmithConfiguration,
} from '../config/flagsmith'

export const REQUIRED_FLAG_NAMES = [
  'human_approval_required',
  'agent_autonomous_actions_enabled',
  'supplier_document_analysis',
  'procurement_risk_scoring',
  'supplier_recommendations',
] as const

export type FlagsmithEnvironmentKey = 'development' | 'production'

export type FlagsmithFlag = {
  name: typeof REQUIRED_FLAG_NAMES[number]
  enabled: boolean
}

export type FlagsmithEnvironment = {
  key: FlagsmithEnvironmentKey
  id: string
  name: string
  flags: FlagsmithFlag[]
}

export type FlagsmithProject = {
  id: string
  name: string
}

export type FlagsmithIntegrationStatus = {
  connectionStatus: 'connected'
  project: FlagsmithProject
  environments: Array<Pick<FlagsmithEnvironment, 'key' | 'id' | 'name'>>
  lastSyncedAt: string
}

export type FlagsmithSnapshot = FlagsmithIntegrationStatus & {
  environments: FlagsmithEnvironment[]
}

export type FlagsmithEnvironmentSnapshot = Omit<FlagsmithIntegrationStatus, 'environments'> & {
  environment: FlagsmithEnvironment
}

export class FlagsmithServiceError extends Error {
  constructor(
    readonly code: string,
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'FlagsmithServiceError'
  }
}

type EnvironmentRecord = {
  id: string
  name: string
}

type IntegrationContext = {
  config: FlagsmithConfiguration
  project: FlagsmithProject
  environments: Record<FlagsmithEnvironmentKey, EnvironmentRecord>
}

type JsonRecord = Record<string, unknown>

const ENVIRONMENTS: Array<{
  key: FlagsmithEnvironmentKey
  name: string
  configKey: 'developmentEnvironmentId' | 'productionEnvironmentId'
}> = [
  { key: 'development', name: 'Development', configKey: 'developmentEnvironmentId' },
  { key: 'production', name: 'Production', configKey: 'productionEnvironmentId' },
]

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function serviceConfiguration(): FlagsmithConfiguration {
  try {
    return getFlagsmithConfiguration()
  } catch (error) {
    if (error instanceof FlagsmithConfigurationError) {
      throw new FlagsmithServiceError(error.code, 503, error.message)
    }

    throw new FlagsmithServiceError(
      'invalid_configuration',
      503,
      'Flagsmith integration configuration is invalid.',
    )
  }
}

async function requestJson(
  config: FlagsmithConfiguration,
  path: string,
): Promise<unknown> {
  let response: Response

  try {
    response = await fetch(`${config.apiUrl}/${path.replace(/^\/+/, '')}`, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `Api-Key ${config.apiToken}`,
      },
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new FlagsmithServiceError(
      'unavailable',
      503,
      'Flagsmith is unavailable. Check the server and try again.',
    )
  }

  if (response.status === 401 || response.status === 403) {
    throw new FlagsmithServiceError(
      'unauthorized',
      502,
      'Flagsmith rejected the backend management credentials.',
    )
  }

  if (response.status === 404) {
    throw new FlagsmithServiceError(
      'upstream_not_found',
      502,
      'The configured Flagsmith project or environment was not found.',
    )
  }

  if (response.status >= 500) {
    throw new FlagsmithServiceError(
      'unavailable',
      503,
      'Flagsmith is unavailable. Check the server and try again.',
    )
  }

  if (!response.ok) {
    throw new FlagsmithServiceError(
      'upstream_error',
      502,
      'Flagsmith returned an unexpected response.',
    )
  }

  try {
    return await response.json() as unknown
  } catch {
    throw new FlagsmithServiceError(
      'invalid_response',
      502,
      'Flagsmith returned an unexpected response.',
    )
  }
}

function requireRecord(value: unknown): JsonRecord {
  if (!isRecord(value)) {
    throw new FlagsmithServiceError(
      'invalid_response',
      502,
      'Flagsmith returned an unexpected response.',
    )
  }

  return value
}

async function loadIntegrationContext(): Promise<IntegrationContext> {
  const config = serviceConfiguration()
  const projectValue = await requestJson(config, `projects/${config.projectId}/`)
  const projectRecord = requireRecord(projectValue)

  if (
    String(projectRecord.id ?? '') !== config.projectId
    || typeof projectRecord.name !== 'string'
  ) {
    throw new FlagsmithServiceError(
      'invalid_response',
      502,
      'Flagsmith returned an unexpected project response.',
    )
  }

  const environmentsValue = await requestJson(
    config,
    `projects/${config.projectId}/environments/`,
  )

  if (!Array.isArray(environmentsValue)) {
    throw new FlagsmithServiceError(
      'invalid_response',
      502,
      'Flagsmith returned an unexpected environment response.',
    )
  }

  const environments = {} as Record<FlagsmithEnvironmentKey, EnvironmentRecord>

  for (const definition of ENVIRONMENTS) {
    const environmentId = config[definition.configKey]
    const match = environmentsValue.find(
      (environment) => isRecord(environment) && String(environment.id ?? '') === environmentId,
    )

    if (
      !isRecord(match)
      || match.name !== definition.name
      || (match.project !== undefined && String(match.project) !== config.projectId)
    ) {
      throw new FlagsmithServiceError(
        'environment_not_found',
        502,
        `The configured ${definition.name} environment was not found in the Flagsmith project.`,
      )
    }

    environments[definition.key] = {
      id: environmentId,
      name: definition.name,
    }
  }

  return {
    config,
    project: {
      id: config.projectId,
      name: projectRecord.name,
    },
    environments,
  }
}

async function loadEnvironmentFlags(
  context: IntegrationContext,
  environmentKey: FlagsmithEnvironmentKey,
): Promise<FlagsmithFlag[]> {
  const environment = context.environments[environmentKey]
  const found = new Map<string, boolean>()
  let page = 1
  let hasNextPage = true

  while (hasNextPage) {
    const query = new URLSearchParams({
      environment: environment.id,
      page_size: '999',
      page: String(page),
    })
    const path = `projects/${context.config.projectId}/features/?${query.toString()}`
    const pageValue = requireRecord(await requestJson(context.config, path))

    if (!Array.isArray(pageValue.results)) {
      throw new FlagsmithServiceError(
        'invalid_response',
        502,
        'Flagsmith returned an unexpected feature response.',
      )
    }

    for (const feature of pageValue.results) {
      if (!isRecord(feature) || typeof feature.name !== 'string') {
        continue
      }

      const featureName = feature.name
      const requiredName = REQUIRED_FLAG_NAMES.find(
        (name) => name.toLowerCase() === featureName.toLowerCase(),
      )

      if (!requiredName || found.has(requiredName)) {
        continue
      }

      const state = feature.environment_feature_state
      if (!isRecord(state) || typeof state.enabled !== 'boolean') {
        continue
      }

      found.set(requiredName, state.enabled)
    }

    if (pageValue.next === null) {
      hasNextPage = false
    } else if (typeof pageValue.next === 'string' && pageValue.next.length > 0 && page < 100) {
      page += 1
    } else {
      throw new FlagsmithServiceError(
        'invalid_response',
        502,
        'Flagsmith returned an unexpected feature pagination response.',
      )
    }

    if (found.size === REQUIRED_FLAG_NAMES.length) {
      hasNextPage = false
    }
  }

  const missing = REQUIRED_FLAG_NAMES.filter((name) => !found.has(name))
  if (missing.length > 0) {
    throw new FlagsmithServiceError(
      'missing_flags',
      502,
      `Required Flagsmith flags or environment states are missing: ${missing.join(', ')}.`,
    )
  }

  return REQUIRED_FLAG_NAMES.map((name) => ({
    name,
    enabled: found.get(name)!,
  }))
}

function publicEnvironments(
  environments: Record<FlagsmithEnvironmentKey, EnvironmentRecord>,
): FlagsmithIntegrationStatus['environments'] {
  return ENVIRONMENTS.map(({ key }) => ({
    key,
    ...environments[key],
  }))
}

export async function getFlagsmithStatus(): Promise<FlagsmithIntegrationStatus> {
  const context = await loadIntegrationContext()

  return {
    connectionStatus: 'connected',
    project: context.project,
    environments: publicEnvironments(context.environments),
    lastSyncedAt: new Date().toISOString(),
  }
}

export async function getFlagsmithSnapshot(): Promise<FlagsmithSnapshot> {
  const context = await loadIntegrationContext()
  const [developmentFlags, productionFlags] = await Promise.all([
    loadEnvironmentFlags(context, 'development'),
    loadEnvironmentFlags(context, 'production'),
  ])

  return {
    connectionStatus: 'connected',
    project: context.project,
    environments: ENVIRONMENTS.map(({ key }) => ({
      key,
      ...context.environments[key],
      flags: key === 'development' ? developmentFlags : productionFlags,
    })),
    lastSyncedAt: new Date().toISOString(),
  }
}

export async function getFlagsmithEnvironmentSnapshot(
  environmentKey: FlagsmithEnvironmentKey,
): Promise<FlagsmithEnvironmentSnapshot> {
  const context = await loadIntegrationContext()
  const flags = await loadEnvironmentFlags(context, environmentKey)

  return {
    connectionStatus: 'connected',
    project: context.project,
    environment: {
      key: environmentKey,
      ...context.environments[environmentKey],
      flags,
    },
    lastSyncedAt: new Date().toISOString(),
  }
}
