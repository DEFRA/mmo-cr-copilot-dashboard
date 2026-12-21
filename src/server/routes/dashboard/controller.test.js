import { JSDOM } from 'jsdom'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

describe('#dashboard route', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  const render = async () => {
    const response = await server.inject({ method: 'GET', url: '/' })
    return { response, document: new JSDOM(response.result).window.document }
  }

  test('Should render the shell the React app mounts into', async () => {
    const { response, document } = await render()

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(document.querySelectorAll('#root')).toHaveLength(1)
  })

  test('Should pass runtime configuration as data attributes', async () => {
    const { document } = await render()

    expect(
      document.querySelector('#root').getAttribute('data-poll-interval-ms')
    ).toBe('15000')
    expect(
      document.querySelector('#root').getAttribute('data-service-name')
    ).toBe('mmo-cr-copilot-dashboard')
  })

  test('Should not use an inline script, so the CSP can forbid them', async () => {
    const { document } = await render()

    const inlineScripts = [...document.querySelectorAll('script')].filter(
      (element) => !element.hasAttribute('src')
    )

    expect(inlineScripts).toHaveLength(0)
  })

  test('Should load the application entry as a module', async () => {
    const { document } = await render()

    const sources = [...document.querySelectorAll('script[type="module"]')].map(
      (element) => element.getAttribute('src')
    )

    expect(sources).toContain('/public/src/client/main.jsx')
  })

  test('Should title the page for the service', async () => {
    const { document } = await render()

    expect(document.querySelector('title').textContent).toBe(
      'Copilot analytics | mmo-cr-copilot-dashboard'
    )
  })

  test('Should explain the dependency on JavaScript', async () => {
    const { document } = await render()

    expect(document.querySelector('noscript').textContent).toContain(
      'needs JavaScript'
    )
  })

  test('Should use the GOV.UK template classes without a theme attribute', async () => {
    const { document } = await render()

    expect(document.documentElement.classList.contains('govuk-template')).toBe(
      true
    )
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(document.body.classList.contains('govuk-template__body')).toBe(true)
    expect(
      document.querySelector('meta[name="theme-color"]').getAttribute('content')
    ).toBe('#008531')
  })

  test('Should link the Defra favicons', async () => {
    const { document } = await render()

    expect(
      document
        .querySelector('link[rel="icon"][type="image/svg+xml"]')
        .getAttribute('href')
    ).toBe('/public/images/favicon.svg')
    expect(
      document
        .querySelector('link[rel="icon"][sizes="48x48"]')
        .getAttribute('href')
    ).toBe('/public/images/favicon.ico')
    expect(
      document
        .querySelector('link[rel="apple-touch-icon"]')
        .getAttribute('href')
    ).toBe('/public/images/apple-touch-icon.png')
  })

  test('Should hand the session cookie details to the client', async () => {
    const { document } = await render()

    expect(
      document.querySelector('#root').getAttribute('data-session-cookie-name')
    ).toBe('session')
    expect(
      document
        .querySelector('#root')
        .getAttribute('data-session-cookie-ttl-hours')
    ).toBe('8')
  })

  test('Should render the skip link as the first focusable element', async () => {
    const { document } = await render()

    const first = document.body.querySelector(
      'a, button, input, select, textarea'
    )

    expect(first.classList.contains('govuk-skip-link')).toBe(true)
    expect(first.getAttribute('href')).toBe('#main-content')
    expect(first.textContent).toBe('Skip to main content')
  })

  test('Should send a content security policy that forbids inline script', async () => {
    const { response } = await render()
    const csp = response.headers['content-security-policy']

    expect(csp).toContain("script-src 'self'")
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'")
    expect(csp).toContain("object-src 'none'")
  })

  test('Should render the error page for an unknown path', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/not-a-page'
    })

    expect(statusCode).toBe(statusCodes.notFound)
    expect(result).toContain('Page not found')
  })
})
