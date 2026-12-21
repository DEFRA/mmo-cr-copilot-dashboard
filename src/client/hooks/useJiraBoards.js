import { useEffect, useState } from 'react'

import { apiFetch, apiUrl } from '../lib/api'

const validBoard = (b) =>
  Number.isInteger(b?.id) && typeof b.label === 'string' && b.label !== ''

/** The Jira scrum boards an admin can take a project's sprints from. */
export function useJiraBoards(slug, enabled = true) {
  const [state, setState] = useState({ boards: [], status: 'idle' })

  useEffect(() => {
    if (!slug || !enabled) {
      return undefined
    }
    const controller = new AbortController()
    setState({ boards: [], status: 'loading' })

    apiFetch(apiUrl(`/api/projects/${encodeURIComponent(slug)}/jira/boards`), {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`)
        }
        return res.json()
      })
      .then((data) => {
        const boards = Array.isArray(data?.boards)
          ? data.boards
              .filter(validBoard)
              .map(({ id, label }) => ({ id, label }))
          : []
        setState({ boards, status: 'success' })
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setState({ boards: [], status: 'error' })
        }
      })

    return () => controller.abort()
  }, [slug, enabled])

  return state
}
