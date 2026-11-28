import { Router } from 'express'
import {
  FlagsmithServiceError,
  getFlagsmithEnvironmentSnapshot,
  getFlagsmithSnapshot,
  getFlagsmithStatus,
  type FlagsmithEnvironmentKey,
} from '../services/flagsmith.service'

const router = Router()
const environmentKeys = new Set<FlagsmithEnvironmentKey>(['development', 'production'])

function handleIntegrationError(res: import('express').Response, error: unknown) {
  if (error instanceof FlagsmithServiceError) {
    return res.status(error.statusCode).json({
      connectionStatus: 'disconnected',
      error: error.message,
      code: error.code,
    })
  }

  return res.status(500).json({
    connectionStatus: 'disconnected',
    error: 'Flagsmith integration failed.',
    code: 'integration_error',
  })
}

router.get('/status', async (_req, res) => {
  try {
    res.status(200).json(await getFlagsmithStatus())
  } catch (error) {
    handleIntegrationError(res, error)
  }
})

router.get('/environments', async (_req, res) => {
  try {
    res.status(200).json(await getFlagsmithSnapshot())
  } catch (error) {
    handleIntegrationError(res, error)
  }
})

router.get('/environments/:environment', async (req, res) => {
  const environment = req.params.environment as FlagsmithEnvironmentKey

  if (!environmentKeys.has(environment)) {
    res.status(404).json({
      connectionStatus: 'disconnected',
      error: 'Unknown Flagsmith environment.',
      code: 'environment_not_found',
    })
    return
  }

  try {
    res.status(200).json(await getFlagsmithEnvironmentSnapshot(environment))
  } catch (error) {
    handleIntegrationError(res, error)
  }
})

export default router
