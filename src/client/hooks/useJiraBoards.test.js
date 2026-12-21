import { renderHook, waitFor } from '@testing-library/react'

import { useJiraBoards } from './useJiraBoards.js'

describe('#useJiraBoards', () => {
  test('Should load the boards and drop malformed ones', async () => {
    fetchMock.mockResponse(
      JSON.stringify({
        boards: [{ id: 7, label: 'CRAR board', extra: 1 }, { id: 'x' }]
      })
    )

    const { result } = renderHook(() => useJiraBoards('CRAR'))

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/projects/CRAR/jira/boards')
    expect(result.current.boards).toEqual([{ id: 7, label: 'CRAR board' }])
  })

  test('Should treat a missing list as no boards', async () => {
    fetchMock.mockResponse(JSON.stringify({}))

    const { result } = renderHook(() => useJiraBoards('CRAR'))

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.boards).toEqual([])
  })

  test('Should report an error when the request fails', async () => {
    fetchMock.mockResponse('', { status: 502 })

    const { result } = renderHook(() => useJiraBoards('CRAR'))

    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.boards).toEqual([])
  })

  test('Should not fetch without a project or when disabled', () => {
    renderHook(() => useJiraBoards(undefined))
    renderHook(() => useJiraBoards('CRAR', false))

    expect(fetchMock).not.toHaveBeenCalled()
  })
})
