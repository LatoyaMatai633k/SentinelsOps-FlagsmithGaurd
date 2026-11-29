import { describe, it, expect } from 'vitest'
import { spawnSync } from 'child_process'
import path from 'path'

describe('env validation', () => {
  it('exits with non-zero code when a required key is missing', () => {
    const result = spawnSync(
      process.execPath,
      [
        '-r',
        'ts-node/register',
        '-e',
        `require(${JSON.stringify(path.resolve('src/config/env.ts'))})`
      ],
      {
        cwd: path.resolve('.'),
        env: {
          SUPABASE_URL: '',
          SUPABASE_ANON_KEY: 'anon',
          SUPABASE_SERVICE_ROLE_KEY: 'service',
          OPENROUTER_API_KEY: 'openrouter',
          TS_NODE_TRANSPILE_ONLY: '1'
        },
        stdio: 'pipe',
        timeout: 3000
      }
    )

    expect(result.status).not.toBe(0)
  })

  it('allows Lobster Trap to be omitted', () => {
    const result = spawnSync(
      process.execPath,
      [
        '-r',
        'ts-node/register',
        '-e',
        `require(${JSON.stringify(path.resolve('src/config/env.ts'))})`
      ],
      {
        cwd: path.resolve('.'),
        env: {
          SUPABASE_URL: 'https://example.supabase.co',
          SUPABASE_ANON_KEY: 'anon',
          SUPABASE_SERVICE_ROLE_KEY: 'service',
          OPENROUTER_API_KEY: 'openrouter',
          TS_NODE_TRANSPILE_ONLY: '1'
        },
        stdio: 'pipe',
        timeout: 3000
      }
    )

    expect(result.status).toBe(0)
  })
})
