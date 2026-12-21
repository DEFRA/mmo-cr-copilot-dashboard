import { Engine as CatboxRedis } from '@hapi/catbox-redis'
import { Engine as CatboxMemory } from '@hapi/catbox-memory'

import { createLogger } from '../logging/logger.js'
import { buildRedisClient } from '../redis-client.js'
import { config } from '#/config/config.js'
import { logError, logInfo } from '#/server/common/helpers/logging/trace-log.js'

const LOG_JOURNEY = 'STARTUP'
const LOG_ENTITY = 'SESSION-CACHE'

export function getCacheEngine(engine) {
  const logger = createLogger()

  if (engine === 'redis') {
    logInfo({
      logger,
      journey: LOG_JOURNEY,
      entity: LOG_ENTITY,
      fn: 'getCacheEngine',
      message: 'REDIS'
    })
    const redisClient = buildRedisClient(config.get('redis'))
    return new CatboxRedis({ client: redisClient })
  }

  if (config.get('isProduction')) {
    logError({
      logger,
      journey: LOG_JOURNEY,
      entity: LOG_ENTITY,
      fn: 'getCacheEngine',
      message: 'MEMORY-IN-PRODUCTION'
    })
  }

  logInfo({
    logger,
    journey: LOG_JOURNEY,
    entity: LOG_ENTITY,
    fn: 'getCacheEngine',
    message: 'MEMORY'
  })
  return new CatboxMemory()
}
