import { act, renderHook, waitFor } from '@testing-library/react'

import { useTimeWindow } from './useTimeWindow.js'

const DAY_MS = 24 * 60 * 60 * 1000
const iso = (ms) => new Date(ms).toISOString()

describe('#useTimeWindow', () => {
  test('Should use the project calendar until the server sprints arrive', () => {
    fetchMock.mockResponse(() => new Promise(() => {}))
    const project = {
      sprintCalendar: { cadenceDays: 7, anchorDate: '2026-11-02T00:00:00.000Z' }
    }

    const { result } = renderHook(() => useTimeWindow('CRAR', project))

    const { start, end } = result.current.activeWindow
    expect(end - start).toBe(7 * DAY_MS)
    expect(result.current.isLive).toBe(true)
    expect(result.current.serverSprints).toEqual([])
    expect(result.current.trendSprints).toHaveLength(4)
  })

  test('Should go live on a gap window between Jira sprints', async () => {
    const now = Date.now()
    const gap = {
      id: null,
      index: 13,
      label: 'Between sprints',
      start: iso(now - 2 * DAY_MS),
      end: iso(now + DAY_MS),
      state: 'gap'
    }
    const closed = {
      id: 42,
      index: 12,
      label: 'CRAR Sprint 12',
      start: iso(now - 16 * DAY_MS),
      end: iso(now - 2 * DAY_MS),
      state: 'closed'
    }
    fetchMock.mockResponse(
      JSON.stringify({
        source: 'jira',
        board: { id: 7, label: 'CRAR board' },
        sprints: [gap, closed]
      })
    )

    const { result } = renderHook(() => useTimeWindow('CRAR', {}))

    await waitFor(() => expect(result.current.serverSprints).toHaveLength(2))
    expect(result.current.serverSprints[0].label).toBe('Between sprints')
    expect(result.current.activeWindow.start).toEqual(new Date(gap.start))
    expect(result.current.activeWindow.end).toEqual(new Date(gap.end))
    expect(result.current.trendSprints).toBe(result.current.serverSprints)
  })

  test('Should fetch the sprints again when the board changes', async () => {
    fetchMock.mockResponse(JSON.stringify({ sprints: [] }))
    const { rerender } = renderHook(
      ({ project }) => useTimeWindow('CRAR', project),
      { initialProps: { project: { jira: {} } } }
    )
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    rerender({ project: { jira: { boardId: 7, boardSource: 'admin' } } })

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  test('Should switch between a custom range and live', () => {
    fetchMock.mockResponse(JSON.stringify({ sprints: [] }))
    const { result } = renderHook(() => useTimeWindow('CRAR', {}))
    const start = new Date('2026-10-01T00:00:00.000Z')
    const end = new Date('2026-10-05T00:00:00.000Z')

    act(() => result.current.applyRange(start, end))
    expect(result.current.mode).toBe('custom')
    expect(result.current.activeWindow).toEqual({ start, end })
    expect(result.current.sonarAsOf).toBe('2026-10-04T23:59:59.000Z')

    act(() => result.current.goLive())
    expect(result.current.isLive).toBe(true)
  })
})
