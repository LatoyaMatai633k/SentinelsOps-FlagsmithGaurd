import dotenv from 'dotenv'
import path from 'path'

dotenv.config({
  path: path.resolve(process.cwd(), '.env'),
})

export type FlagsmithConfiguration = {
  apiUrl: string
  apiToken: string
  projectId: string
  developmentEnvironmentId: string
  productionEnvironmentId: string
}

export class FlagsmithConfigurationError extends Error {
  constructor(
    readonly code: 'not_configured' | 'incomplete_configuration' | 'invalid_configuration',
    message: string,
  ) {
    super(message)
    this.name = 'FlagsmithConfigurationError'
  }
}

export function getFlagsmithConfiguration(): FlagsmithConfiguration {
  const values = {
    apiUrl: process.env.FLAGSMITH_API_URL,
    apiToken: process.env.FLAGSMITH_API_TOKEN,
    projectId: process.env.FLAGSMITH_PROJECT_ID,
    developmentEnvironmentId: process.env.FLAGSMITH_DEVELOPMENT_ENVIRONMENT_ID,
    productionEnvironmentId: process.env.FLAGSMITH_PRODUCTION_ENVIRONMENT_ID,
  }
  const entries = Object.entries(values) as Array<[keyof typeof values, string | undefined]>
  const missing = entries.filter(([, value]) => !value?.trim()).map(([key]) => key)

  if (missing.length === entries.length) {
    throw new FlagsmithConfigurationError(
      'not_configured',
      'Flagsmith integration is not configured.',
    )
  }

  if (missing.length > 0) {
    throw new FlagsmithConfigurationError(
      'incomplete_configuration',
      'Flagsmith integration configuration is incomplete.',
    )
  }

  const apiUrl = values.apiUrl!.trim().replace(/\/+$/, '')
  let parsedUrl: URL

  try {
    parsedUrl = new URL(apiUrl)
  } catch {
    throw new FlagsmithConfigurationError(
      'invalid_configuration',
      'Flagsmith API URL configuration is invalid.',
    )
  }

  if (
    !['http:', 'https:'].includes(parsedUrl.protocol)
    || parsedUrl.username
    || parsedUrl.password
    || parsedUrl.search
    || parsedUrl.hash
    || !parsedUrl.pathname.replace(/\/+$/, '').endsWith('/api/v1')
  ) {
    throw new FlagsmithConfigurationError(
      'invalid_configuration',
      'Flagsmith API URL must be an HTTP(S) API v1 base URL without embedded credentials or query values.',
    )
  }

  const projectId = values.projectId!.trim()
  const developmentEnvironmentId = values.developmentEnvironmentId!.trim()
  const productionEnvironmentId = values.productionEnvironmentId!.trim()

  if (
    !/^[1-9]\d*$/.test(projectId)
    || !/^[1-9]\d*$/.test(developmentEnvironmentId)
    || !/^[1-9]\d*$/.test(productionEnvironmentId)
    || developmentEnvironmentId === productionEnvironmentId
    || !values.apiToken!.trim()
    || /[\r\n]/.test(values.apiToken!)
  ) {
    throw new FlagsmithConfigurationError(
      'invalid_configuration',
      'Flagsmith project, environment, or API token configuration is invalid.',
    )
  }

  return {
    apiUrl,
    apiToken: values.apiToken!,
    projectId,
    developmentEnvironmentId,
    productionEnvironmentId,
  }
}
