import { useId, useState } from 'react'

import {
  Button,
  ErrorMessage,
  ErrorSummary,
  InsetText,
  NotificationBanner,
  Radios
} from '../govuk'
import { useJiraBoards } from '../../hooks/useJiraBoards.js'
import { jsonWrite } from '../../lib/api'
import { checkedWrite, toApiError } from '../../lib/api-errors'

const SAVE_FAILED = 'The sprint source could not be saved'
const LOAD_FAILED =
  'The Jira boards could not be loaded. The sprint period below still applies.'
const NONE = 'none'

const hasSavedBoard = (jira) =>
  jira?.boardSource !== NONE && Number.isInteger(jira?.boardId)

const savedChoice = (jira) =>
  hasSavedBoard(jira) ? String(jira.boardId) : NONE

function radioItems(boards, jira) {
  const items = boards.map((b) => ({
    value: String(b.id),
    text: b.label,
    hint: 'Jira board'
  }))
  // A saved board Jira no longer lists stays visible rather than silently changing.
  if (hasSavedBoard(jira) && !boards.some((b) => b.id === jira.boardId)) {
    items.unshift({
      value: String(jira.boardId),
      text: jira.boardLabel ?? `Board ${jira.boardId}`,
      hint: 'Jira board'
    })
  }
  return items
}

/** Settings → JIRA: where the project's sprints come from, a Jira board or a fixed period. */
export function SprintSourceSection({ project, onSaved, onDirtyChange }) {
  const radiosId = useId()
  const { boards, status } = useJiraBoards(project?.slug)
  const jira = project?.jira
  const saved = savedChoice(jira)
  const [picked, setPicked] = useState(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [failure, setFailure] = useState(null)
  const choice = picked ?? saved
  const dirty = choice !== saved

  const choose = (value) => {
    setNotice(null)
    setFailure(null)
    setPicked(value)
    onDirtyChange?.(value !== saved)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (saving || !dirty) {
      return
    }
    setNotice(null)
    setFailure(null)
    setSaving(true)
    try {
      await checkedWrite(
        jsonWrite(
          `/api/projects/${encodeURIComponent(project.slug)}/jira/board`,
          'PUT',
          { boardId: choice === NONE ? null : Number(choice) }
        ),
        { fallback: SAVE_FAILED, notFound: 'That project no longer exists' }
      )
      const board = boards.find((b) => String(b.id) === choice)
      setNotice({
        id: Date.now(),
        text:
          choice === NONE
            ? 'Sprint source saved. Sprints use the fixed sprint period.'
            : board?.label
              ? `Sprint source saved. Sprints come from the Jira board ${board.label}.`
              : 'Sprint source saved. Sprints come from the Jira board.'
      })
      setPicked(null)
      onDirtyChange?.(false)
      onSaved?.()
    } catch (err) {
      setFailure({ id: Date.now(), text: toApiError(err, SAVE_FAILED).message })
    } finally {
      setSaving(false)
    }
  }

  const items = radioItems(boards, jira)
  const noBoards = status === 'success' && items.length === 0

  return (
    <section aria-labelledby={`${radiosId}-heading`}>
      <h3 className="govuk-heading-s" id={`${radiosId}-heading`}>
        Sprint source
      </h3>
      {notice && (
        <NotificationBanner key={notice.id} type="success" autoFocus>
          {notice.text}
        </NotificationBanner>
      )}
      {failure && (
        <ErrorSummary
          key={failure.id}
          errors={[{ href: `#${radiosId}`, text: failure.text }]}
        />
      )}
      {status === 'loading' && (
        <p className="govuk-body" role="status">
          Loading Jira boards…
        </p>
      )}
      {status === 'error' && <ErrorMessage>{LOAD_FAILED}</ErrorMessage>}
      {noBoards && (
        <InsetText>
          No Jira scrum boards were found for this project. Sprints use the
          fixed sprint period below.
        </InsetText>
      )}
      {status === 'success' && !noBoards && (
        <form onSubmit={submit} noValidate>
          <Radios
            idPrefix={radiosId}
            name="sprint-source"
            legend="Where do sprints come from?"
            legendSize="s"
            errorMessage={failure?.text}
            items={[
              ...items,
              { value: NONE, text: 'Use a fixed sprint period' }
            ]}
            value={choice}
            onChange={choose}
          />
          {jira?.boardSource === 'detected' && (
            <InsetText>Detected automatically from Jira.</InsetText>
          )}
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save sprint source'}
          </Button>
        </form>
      )}
    </section>
  )
}
