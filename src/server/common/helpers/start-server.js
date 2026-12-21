import { createServer } from '../../server.js'
import { config } from '#/config/config.js'
import { logInfo } from '#/server/common/helpers/logging/trace-log.js'

async function startServer() {
  const server = await createServer()
  await server.start()

  logInfo({
    logger: server.logger,
    journey: 'STARTUP',
    entity: 'SERVER',
    fn: 'startServer',
    message: 'STARTED',
    data: { port: config.get('port') }
  })

  return server
}

export { startServer }
