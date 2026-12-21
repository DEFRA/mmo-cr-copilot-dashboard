import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { axeViolations } from '#/test-helpers/axe.js'
import { SprintPeriodPanel } from './SprintPeriodPanel'

const PROJECT = {
  slug: 'CRAR',
  name: 'Catch Recording',
  jira: { projectKeys: ['CRAR'] },
  sprintCalendar: { cadenceDays: 14, anchorDate: '2026-07-08T00:00:00.000Z' }
}
const URL = '/api/projects/CRAR/sprint-calendar'

const BOARDS_URL = '/api/projects/CRAR/jira/boards'
const BOARD_URL = '/api/projects/CRAR/jira/board'
const callsTo = (url) => fetchMock.mock.calls.filter(([u]) => u === url)

// Answers the boards list, and everything else with the given response.
function respond({
  boards = [],
  boardsStatus = 200,
  other = {},
  otherStatus = 200
}) {
  fetchMock.mockResponse((request) => {
    const url = new globalThis.URL(request.url, 'http://localhost').pathname
    return url === BOARDS_URL
      ? Promise.resolve({
          status: boardsStatus,
          body: JSON.stringify({ boards })
        })
      : Promise.resolve({ status: otherStatus, body: JSON.stringify(other) })
  })
}

const lengthInput = () =>
  screen.getByRole('textbox', { name: 'Sprint length in days' })
const dateField = (name) => screen.getByRole('textbox', { name })
const save = () =>
  userEvent.click(screen.getByRole('button', { name: 'Save sprint period' }))

async function enter({ length, day, month, year }) {
  if (length !== undefined) {
    await userEvent.clear(lengthInput())
    if (length) {
      await userEvent.type(lengthInput(), length)
    }
  }
  for (const [name, value] of [
    ['Day', day],
    ['Month', month],
    ['Year', year]
  ]) {
    if (value === undefined) {
      continue
    }
    await userEvent.clear(dateField(name))
    if (value) {
      await userEvent.type(dateField(name), value)
    }
  }
}

const BOARDS = [
  { id: 7, label: 'CRAR board' },
  { id: 9, label: 'CRAR support board' }
]
const radio = (name) => screen.findByRole('radio', { name: new RegExp(name) })
const saveSource = () =>
  userEvent.click(screen.getByRole('button', { name: 'Save sprint source' }))

describe('#SprintPeriodPanel sprint source', () => {
  test('Should offer each board and the fixed period, with the saved one chosen', async () => {
    respond({ boards: BOARDS })
    render(
      <SprintPeriodPanel
        project={{
          ...PROJECT,
          jira: { ...PROJECT.jira, boardId: 7, boardSource: 'detected' }
        }}
      />
    )

    expect(
      await screen.findByRole('group', { name: 'Where do sprints come from?' })
    ).toBeVisible()
    expect(await radio('CRAR board')).toBeChecked()
    expect(await radio('CRAR support board')).not.toBeChecked()
    expect(await radio('Use a fixed sprint period')).not.toBeChecked()
    expect(screen.getAllByText('Jira board')).toHaveLength(2)
    expect(screen.getByText('Detected automatically from Jira.')).toBeVisible()
    expect(callsTo(BOARDS_URL)).toHaveLength(1)
  })

  test('Should save a chosen board and tell the app', async () => {
    respond({ boards: BOARDS, other: { slug: 'CRAR' } })
    const onSaved = vi.fn()
    render(<SprintPeriodPanel project={PROJECT} onSaved={onSaved} />)

    await userEvent.click(await radio('CRAR support board'))
    await saveSource()

    expect(
      await screen.findByText(
        'Sprint source saved. Sprints come from the Jira board CRAR support board.'
      )
    ).toBeVisible()
    const [[, options]] = callsTo(BOARD_URL)
    expect(options.method).toBe('PUT')
    expect(JSON.parse(options.body)).toEqual({ boardId: 9 })
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  test('Should save the fixed sprint period as no board', async () => {
    respond({ boards: BOARDS, other: { slug: 'CRAR' } })
    const onDirtyChange = vi.fn()
    render(
      <SprintPeriodPanel
        project={{ ...PROJECT, jira: { ...PROJECT.jira, boardId: 7 } }}
        onDirtyChange={onDirtyChange}
      />
    )

    await userEvent.click(await radio('Use a fixed sprint period'))
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    await saveSource()

    expect(
      await screen.findByText(
        'Sprint source saved. Sprints use the fixed sprint period.'
      )
    ).toBeVisible()
    expect(JSON.parse(callsTo(BOARD_URL)[0][1].body)).toEqual({ boardId: null })
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
  })

  test('Should show a failed save in the error summary', async () => {
    respond({ boards: BOARDS, other: { message: 'no' }, otherStatus: 403 })
    render(<SprintPeriodPanel project={PROJECT} />)

    await userEvent.click(await radio('CRAR board'))
    await saveSource()

    expect(
      await screen.findByRole('link', {
        name: 'You do not have permission to do this'
      })
    ).toBeVisible()
  })

  test('Should keep a saved board that Jira no longer lists', async () => {
    respond({ boards: [BOARDS[1]] })
    render(
      <SprintPeriodPanel
        project={{
          ...PROJECT,
          jira: { ...PROJECT.jira, boardId: 7, boardLabel: 'Old board' }
        }}
      />
    )

    expect(await radio('Old board')).toBeChecked()
  })

  test('Should explain when no boards were found', async () => {
    respond({ boards: [] })
    render(<SprintPeriodPanel project={PROJECT} />)

    expect(
      await screen.findByText(
        'No Jira scrum boards were found for this project. Sprints use the fixed sprint period below.'
      )
    ).toBeVisible()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(lengthInput()).toBeEnabled()
  })

  test('Should show an error when the boards cannot be loaded and keep the form usable', async () => {
    respond({ boardsStatus: 502 })
    render(<SprintPeriodPanel project={PROJECT} />)

    expect(
      await screen.findByText(/The Jira boards could not be loaded/)
    ).toBeVisible()
    expect(lengthInput()).toBeEnabled()
  })

  test('Should not show the section without a Jira connection', () => {
    respond({ boards: BOARDS })
    render(<SprintPeriodPanel project={{ ...PROJECT, jira: null }} />)

    expect(screen.queryByText('Sprint source')).not.toBeInTheDocument()
    expect(callsTo(BOARDS_URL)).toHaveLength(0)
  })

  test('Should have no axe violations', async () => {
    respond({ boards: BOARDS })
    const { container } = render(<SprintPeriodPanel project={PROJECT} />)
    await radio('CRAR board')

    expect(await axeViolations(container)).toStrictEqual([])
  })
})

describe('#SprintPeriodPanel', () => {
  test('Should show the saved sprint period in the form', () => {
    render(<SprintPeriodPanel project={PROJECT} />)

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sprint Period' })
    ).toBeInTheDocument()
    expect(screen.getByText('14 days, counted from 8 July 2026')).toBeVisible()
    expect(lengthInput()).toHaveValue('14')
    expect(dateField('Day')).toHaveValue('8')
    expect(dateField('Month')).toHaveValue('7')
    expect(dateField('Year')).toHaveValue('2026')
  })

  test('Should fall back to the default period for a project without one', () => {
    render(<SprintPeriodPanel project={{ ...PROJECT, sprintCalendar: null }} />)

    expect(lengthInput()).toHaveValue('14')
    expect(dateField('Day')).toHaveValue('8')
  })

  test('Should save a new period, announce it and tell the app', async () => {
    respond({ other: { slug: 'CRAR' } })
    const onSaved = vi.fn()
    render(<SprintPeriodPanel project={PROJECT} onSaved={onSaved} />)

    await enter({ length: '7', day: '2', month: '11', year: '2026' })
    await save()

    expect(
      await screen.findByText(
        'Sprint period saved. Sprints are 7 days long, counted from 2 November 2026.'
      )
    ).toBeVisible()
    const [[url, options]] = callsTo(URL)
    expect(url).toBe(URL)
    expect(options.method).toBe('PUT')
    expect(options.headers['x-requested-with']).toBe('XMLHttpRequest')
    expect(JSON.parse(options.body)).toEqual({
      cadenceDays: 7,
      anchorDate: '2026-11-02T00:00:00.000Z'
    })
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByText(/You have unsaved changes/)
    ).not.toBeInTheDocument()
  })

  test.each([
    [{ length: '' }, 'Enter the sprint length in days'],
    [
      { length: '31' },
      'Sprint length must be a whole number of days from 1 to 30'
    ],
    [{ day: '', month: '', year: '' }, 'Enter the date a sprint started'],
    [{ day: '31', month: '2' }, 'The sprint start date must be a real date']
  ])('Should not save %o and explain why', async (input, message) => {
    respond({})
    render(<SprintPeriodPanel project={PROJECT} />)

    await enter(input)
    await save()

    expect(screen.getByRole('link', { name: message })).toBeInTheDocument()
    expect(callsTo(URL)).toHaveLength(0)
  })

  test('Should show a refusal from the server', async () => {
    respond({ other: { message: 'no' }, otherStatus: 403 })
    render(<SprintPeriodPanel project={PROJECT} />)

    await enter({ length: '10' })
    await save()

    expect(
      await screen.findByText('You do not have permission to do this')
    ).toBeVisible()
  })

  test('Should report unsaved changes and cancel them', async () => {
    const onDirtyChange = vi.fn()
    render(
      <SprintPeriodPanel project={PROJECT} onDirtyChange={onDirtyChange} />
    )

    await enter({ length: '10' })
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByText(/You have unsaved changes/)).toBeVisible()

    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel changes' })
    )

    expect(lengthInput()).toHaveValue('14')
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
  })

  test('Should say when the Jira board sets the sprints', () => {
    respond({})
    render(
      <SprintPeriodPanel
        project={{
          ...PROJECT,
          jira: { ...PROJECT.jira, boardId: 7, boardLabel: 'CRAR board' }
        }}
      />
    )

    expect(
      screen.getByText(/takes its sprints from its Jira board, CRAR board/)
    ).toBeVisible()
  })

  test('Should load a newly saved period from the project', async () => {
    const { rerender } = render(<SprintPeriodPanel project={PROJECT} />)

    rerender(
      <SprintPeriodPanel
        project={{
          ...PROJECT,
          sprintCalendar: {
            cadenceDays: 21,
            anchorDate: '2026-09-01T00:00:00.000Z'
          }
        }}
      />
    )

    await waitFor(() => expect(lengthInput()).toHaveValue('21'))
    expect(dateField('Month')).toHaveValue('9')
  })

  test('Should have no axe violations, with or without errors', async () => {
    respond({})
    const { container } = render(<SprintPeriodPanel project={PROJECT} />)
    expect(await axeViolations(container)).toStrictEqual([])

    await enter({ length: '' })
    await save()
    expect(await axeViolations(container)).toStrictEqual([])
  })
})
