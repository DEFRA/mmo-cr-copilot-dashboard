import process from 'node:process'

import { startServer } from '#/server/common/helpers/start-server.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'
import { logError } from '#/server/common/helpers/logging/trace-log.js'

await startServer()

process.on('unhandledRejection', (error) => {
  logError({
    logger: createLogger(),
    journey: 'PROCESS',
    entity: 'NODE',
    fn: 'unhandledRejection',
    message: 'FAILURE',
    error
  })
  process.exitCode = 1
})
