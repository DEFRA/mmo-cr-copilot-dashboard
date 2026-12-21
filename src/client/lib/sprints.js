/**
 * Sprint helpers. "Live" on the dashboard means "the sprint that contains
 * now". Sprints come from the server (a Jira board or the project's fixed
 * period); these helpers count a fixed cadence from a project's sprint
 * calendar, for use while the server list loads or when it fails.
 */

import { parseDate } from './onboarding.js'

const DAY_MS = 24 * 60 * 60 * 1000

// Matches the backend default for a project that has never set its sprint period.
export const DEFAULT_SPRINT_CALENDAR = {
  cadenceDays: 14,
  anchorDate: '2026-07-08T00:00:00.000Z'
}

const SPRINT_LENGTH_DAYS = DEFAULT_SPRINT_CALENDAR.cadenceDays

function toTime(d) {
  return d instanceof Date ? d.getTime() : new Date(d).getTime()
}

const calendarOf = (calendar) => ({ ...DEFAULT_SPRINT_CALENDAR, ...calendar })

/** The sprint window that contains `date`. `end` is exclusive. */
export function sprintForDate(date = new Date(), calendar = undefined) {
  const { cadenceDays, anchorDate } = calendarOf(calendar)
  const lengthMs = cadenceDays * DAY_MS
  const anchor = toTime(anchorDate)
  const index = Math.floor((toTime(date) - anchor) / lengthMs)
  const start = new Date(anchor + index * lengthMs)
  const end = new Date(start.getTime() + lengthMs)
  return { index, start, end }
}

/** The sprint containing the current moment. */
export function currentSprint(calendar = undefined) {
  return sprintForDate(new Date(), calendar)
}

/** `count` sprints ending with the current one, newest first. */
export function recentSprints(
  count = 4,
  from = new Date(),
  calendar = undefined
) {
  const lengthMs = calendarOf(calendar).cadenceDays * DAY_MS
  const cur = sprintForDate(from, calendar)
  const out = []
  for (let i = 0; i < count; i += 1) {
    const start = new Date(cur.start.getTime() - i * lengthMs)
    const end = new Date(start.getTime() + lengthMs)
    out.push({ index: cur.index - i, start, end })
  }
  return out
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

/**
 * Compact label for a sprint window, e.g. "8–21 Jul" or "29 Jun–12 Jul".
 * `end` is treated as exclusive, so the displayed last day is end − 1 day.
 */
export function formatSprintRange(start, end) {
  const s = start instanceof Date ? start : new Date(start)
  const lastDay = new Date(toTime(end) - DAY_MS)
  const sameMonth = s.getMonth() === lastDay.getMonth()
  const sameYear = s.getFullYear() === lastDay.getFullYear()
  const yearSuffix = sameYear ? '' : ` ${lastDay.getFullYear()}`
  if (sameMonth && sameYear) {
    return `${s.getDate()}–${lastDay.getDate()} ${MONTHS[lastDay.getMonth()]}`
  }
  return `${s.getDate()} ${MONTHS[s.getMonth()]}–${lastDay.getDate()} ${MONTHS[lastDay.getMonth()]}${yearSuffix}`
}

/** A sprint's range, led by its name (a Jira sprint, "Between sprints") when it has one. */
export function describeSprint(sprint) {
  const range = formatSprintRange(sprint.start, sprint.end)
  return sprint.label ? `${sprint.label}, ${range}` : range
}

/** Human label for an arbitrary window including time-of-day. */
export function formatWindow(start, end) {
  const opts = {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }
  const s = new Date(start).toLocaleString(undefined, opts)
  const e = new Date(end).toLocaleString(undefined, opts)
  return `${s} → ${e}`
}

/** Convert a Date to the `value` a <input type="datetime-local"> expects. */
export function toDateTimeLocal(date) {
  const d = date instanceof Date ? date : new Date(date)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const pad2 = (n) => String(n).padStart(2, '0')

/** `dd/mm/yyyy` for the period filter's date inputs. */
export function toDateInput(date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** `hh:mm` for a <input type="time">. */
export function toTimeInput(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** Parses `dd/mm/yyyy` plus `hh:mm` as local time; null when either is invalid. */
export function parseDateTime(date, time) {
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(date).trim())
  const t = /^(\d{2}):(\d{2})$/.exec(String(time ?? ''))
  if (!d || !t) {
    return null
  }
  const [, dayStr, monthStr, yearStr] = d
  const [, hourStr, minuteStr] = t
  const [day, month, year] = [
    Number(dayStr),
    Number(monthStr) - 1,
    Number(yearStr)
  ]
  const parsed = new Date(year, month, day, Number(hourStr), Number(minuteStr))
  return parsed.getDate() === day && parsed.getMonth() === month ? parsed : null
}

export { SPRINT_LENGTH_DAYS }

export const MAX_SPRINT_LENGTH_DAYS = 30

function sprintLengthError(length) {
  const days = String(length ?? '').trim()
  if (!days) {
    return 'Enter the sprint length in days'
  }
  const valid =
    /^\d+$/.test(days) &&
    Number(days) >= 1 &&
    Number(days) <= MAX_SPRINT_LENGTH_DAYS
  return valid
    ? null
    : `Sprint length must be a whole number of days from 1 to ${MAX_SPRINT_LENGTH_DAYS}`
}

function sprintStartError(start) {
  if (!start.day && !start.month && !start.year) {
    return 'Enter the date a sprint started'
  }
  return parseDate(start) ? null : 'The sprint start date must be a real date'
}

/** Field errors for the sprint period form (`length`, `start`); empty when valid. */
export function sprintPeriodErrors({ length, start }) {
  const errors = {
    length: sprintLengthError(length),
    start: sprintStartError(start)
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message)
  )
}
