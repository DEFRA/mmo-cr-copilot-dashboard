import Boom from '@hapi/boom'

import { config } from '#/config/config.js'
import { logError } from '#/server/common/helpers/logging/trace-log.js'

/**
 * Thin client for mmo-cr-copilot-backend.
 *
 * The backend is an internal CDP service, so requests go direct rather than
 * through the outbound proxy. Only paths this module builds are ever requested
 * — the browser never supplies a backend path — which keeps the proxy from
 * becoming an open redirector.
 */

const JSON_HEADERS = { Accept: 'application/json' }

// Callers may set only these; a browser header can never reach the backend.
const ALLOWED_HEADERS = new Set(['authorization', 'x-ingest-token'])

function allowedHeaders(headers = {}) {
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name, value]) =>
        value !== undefined && ALLOWED_HEADERS.has(name.toLowerCase())
    )
  )
}

// Without a regex: `/\/+$/` backtracks super-linearly on long input.
function trimTrailingSlashes(value) {
  let end = value.length
  while (end > 0 && value[end - 1] === '/') {
    end -= 1
  }
  return value.slice(0, end)
}

function buildUrl(baseUrl, path, query) {
  const url = new URL(`${trimTrailingSlashes(baseUrl)}${path}`)

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value))
    }
  }

  return url
}

export async function backendRequest(
  { path, method = 'GET', query, body, headers, logger },
  {
    baseUrl = config.get('backend.apiUrl'),
    timeoutMs = config.get('backend.requestTimeoutMs')
  } = {}
) {
  const url = buildUrl(baseUrl, path, query)

  let response
  try {
    response = await fetch(url, {
      method,
      headers: {
        ...JSON_HEADERS,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...allowedHeaders(headers)
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (error) {
    logError({
      logger,
      journey: 'BACKEND-CLIENT',
      entity: 'REQUEST',
      fn: 'backendRequest',
      message: 'FAILURE',
      error,
      data: { method }
    })
    throw Boom.badGateway('The analytics backend could not be reached')
  }

  const text = await response.text()
  let payload = null

  if (text) {
    try {
      payload = JSON.parse(text)
    } catch (error) {
      logError({
        logger,
        journey: 'BACKEND-CLIENT',
        entity: 'RESPONSE',
        fn: 'backendRequest',
        message: 'NON-JSON-BODY',
        error,
        data: { method, statusCode: response.status }
      })
      throw Boom.badGateway(
        'The analytics backend returned an invalid response'
      )
    }
  }

  return { statusCode: response.status, payload }
}
