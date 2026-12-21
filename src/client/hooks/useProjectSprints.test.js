import { renderHook, waitFor } from '@testing-library/react'

import { useProjectSprints } from './useProjectSprints.js'

describe('#useProjectSprints', () => {
  test('Should fetch the project calendar and parse the windows', async () => {
    fetchMock.mockResponse(
      JSON.stringify({
        sprints: [
          {
            index: 2,
            label: 'Sprint 2',
            start: '2026-10-14T00:00:00.000Z',
            end: '2026-10-28T00:00:00.000Z'
          },
          { index: 1, label: 'Bad', start: 'nope', end: 'nope' }
        ]
      })
    )

    const { result } = renderHook(() => useProjectSprints('mmo-cr'))

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/projects/mmo-cr/sprints?count=4'
    )
    expect(result.current.source).toBeNull()
    expect(result.current.board).toBeNull()
    expect(result.current.sprints).toEqual([
      {
        id: null,
        index: 2,
        label: 'Sprint 2',
        state: undefined,
        start: new Date('2026-10-14T00:00:00.000Z'),
        end: new Date('2026-10-28T00:00:00.000Z')
      }
    ])
  })

  test('Should fall back to an empty list when the request fails', async () => {
    fetchMock.mockResponse('', { status: 500 })

    const { result } = renderHook(() => useProjectSprints('mmo-cr'))

    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.sprints).toEqual([])
  })

  test('Should not fetch without a project', () => {
    renderHook(() => useProjectSprints(undefined))

    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should fetch again when the sprint period changes', async () => {
    fetchMock.mockResponse(JSON.stringify({ sprints: [] }))
    const { result, rerender } = renderHook(
      ({ revision }) => useProjectSprints('mmo-cr', 4, revision),
      { initialProps: { revision: '14|2026-07-08' } }
    )
    await waitFor(() => expect(result.current.status).toBe('success'))

    rerender({ revision: '7|2026-11-02' })

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  test('Should parse a Jira board source with a gap window', async () => {
    fetchMock.mockResponse(
      JSON.stringify({
        source: 'jira',
        board: { id: 7, label: 'CRAR board' },
        sprints: [
          {
            id: null,
            index: 13,
            label: 'Between sprints',
            start: '2026-10-28T00:00:00.000Z',
            end: '2026-10-30T00:00:00.000Z',
            state: 'gap'
          },
          {
            id: 42,
            index: 12,
            label: 'CRAR Sprint 12',
            start: '2026-10-14T00:00:00.000Z',
            end: '2026-10-28T00:00:00.000Z',
            state: 'closed'
          }
        ]
      })
    )

    const { result } = renderHook(() => useProjectSprints('mmo-cr'))

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.source).toBe('jira')
    expect(result.current.board).toEqual({ id: 7, label: 'CRAR board' })
    expect(result.current.sprints.map((s) => [s.id, s.label, s.state])).toEqual(
      [
        [null, 'Between sprints', 'gap'],
        [42, 'CRAR Sprint 12', 'closed']
      ]
    )
  })

  test('Should parse the cadence source and ignore a malformed board', async () => {
    fetchMock.mockResponse(
      JSON.stringify({
        source: 'cadence',
        board: { id: 'x' },
        sprints: [
          {
            id: null,
            index: 1,
            label: 'Sprint 1',
            start: '2026-10-14T00:00:00.000Z',
            end: '2026-10-28T00:00:00.000Z',
            state: 'cadence'
          }
        ]
      })
    )

    const { result } = renderHook(() => useProjectSprints('mmo-cr'))

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.source).toBe('cadence')
    expect(result.current.board).toBeNull()
    expect(result.current.sprints[0].state).toBe('cadence')
  })
})
