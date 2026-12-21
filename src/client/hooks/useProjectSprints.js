import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

const SOURCES = new Set(['jira', 'cadence'])

const toWindow = (s) => ({
  id: s.id ?? null,
  index: s.index,
  label: s.label,
  state: s.state,
  start: new Date(s.start),
  end: new Date(s.end)
})

const isValidWindow = (w) =>
  !Number.isNaN(w.start.getTime()) &&
  !Number.isNaN(w.end.getTime()) &&
  w.end > w.start

const toBoard = (board) =>
  Number.isInteger(board?.id) && typeof board.label === 'string'
    ? { id: board.id, label: board.label }
    : null

const EMPTY = { sprints: [], source: null, board: null }

/**
 * The project's sprints from the server, newest first: from its Jira board
 * (`source: 'jira'`) or its fixed period (`'cadence'`). The first one holds
 * now, and may be a "Between sprints" gap. An empty list means "use the local
 * fixed cadence", including while loading and on error. A new `revision` (the
 * saved sprint period or board) fetches the sprints again.
 */
export function useProjectSprints(slug, count = 4, revision = null) {
  const [state, setState] = useState({ ...EMPTY, status: 'idle' })

  useEffect(() => {
    if (!slug) {
      return undefined
    }
    const controller = new AbortController()
    setState({ ...EMPTY, status: 'loading' })

    apiFetch(
      `/api/projects/${encodeURIComponent(slug)}/sprints?count=${count}`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      }
    )
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`)
        }
        return res.json()
      })
      .then((data) => {
        const sprints = (Array.isArray(data?.sprints) ? data.sprints : [])
          .map(toWindow)
          .filter(isValidWindow)
        setState({
          sprints,
          source: SOURCES.has(data?.source) ? data.source : null,
          board: toBoard(data?.board),
          status: 'success'
        })
      })
      .catch((err) => {
        if (err.name === 'AbortError') {
          return
        }
        setState({ ...EMPTY, status: 'error' })
      })

    return () => controller.abort()
  }, [slug, count, revision])

  return state
}
