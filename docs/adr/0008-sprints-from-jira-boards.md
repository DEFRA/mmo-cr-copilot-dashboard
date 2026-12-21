# 0008. Sprints from Jira boards

- **Status:** Accepted
- **Date:** 2026-12-21

## Context

Until now a project's sprints came from a fixed period set by hand (a length in days and the date one sprint started).
That drifts from the real sprints: teams change length, skip a sprint, or run several at once. Jira already holds the
real sprints on a scrum board.

The backend decides where sprints come from and how they are cached (backend ADR 0016). This dashboard only proxies the
choice and shows the result. The `/sprints` response has a new shape, and the project's `jira` object gains `boardId`,
`boardLabel` and `boardSource`.

## Decision

- **Board by default.** The backend detects a single scrum board for the project's Jira key and uses it
  (`boardSource: 'detected'`). An admin can pick another board (`'admin'`) or choose the fixed period (`'none'`). The
  hand-set period stays as the fallback when Jira cannot be read.
- **Sprint source setting.** Settings → JIRA → Sprint Period gains a "Sprint source" section with a radio per Jira board
  and a "Use a fixed sprint period" radio. It shows only for a project connected to Jira, and only to project admins and
  dashboard admins, like the rest of the panel.
- **Two new proxy routes**, each with its own path and a joi schema: `GET /api/projects/{slug}/jira/boards` and
  `PUT /api/projects/{slug}/jira/board` with `{ boardId: positive integer | null }`. `boardId` is removed from the project
  create and update schemas, so board changes go only through this route.
- **New sprints response.** `useProjectSprints` reads `{ source, board, sprints }`. Each sprint keeps `id`, `label` and
  `state` (`active`, `closed`, `gap` or `cadence`). The first sprint always contains now.
- **"Between sprints".** When no Jira sprint is active the server returns a gap window, and the period filter shows it as
  the live window under that label. The date range is still shown.
- **Local fallback follows the project.** `sprintForDate`, `currentSprint` and `recentSprints` take the project's
  `sprintCalendar` and no longer carry a hard-coded anchor. They apply only while sprints load or when the request fails.
- **Refetch on change.** The sprint list is fetched again when the sprint period, `jira.boardId` or `jira.boardSource`
  changes.
- **Labels.** The period filter, the live chip and the sprint trends show the sprint label (a Jira sprint name or
  "Between sprints") next to the date range.

## Consequences

- Sprint boundaries match Jira, including parallel sprints and gaps, and need no manual upkeep.
- The dashboard depends on the backend response shape. The backend must ship ADR 0016 first.
- The fixed period remains a supported choice, so the settings form is kept.
- Settings fetches the boards live from Jira when the panel opens. A Jira outage shows an error in the section and leaves
  the fixed period form usable.
- Board labels are data from Jira. They are shown but never logged.

## Alternatives considered

- **Fixed period only** — the status quo; it drifts from the real sprints.
- **Browser calls Jira or the backend directly** — breaks the backend-for-frontend boundary and the proxy allow-list.
- **Hide the live window between sprints** — leaves the dashboard without a live window for days at a time.

## References

- Backend ADR 0016 in `mmo-cr-copilot-backend` (`docs/adr/`), Jira board sprints.
- [ADR 0007](0007-cdp-safe-structured-logging.md), CDP-safe structured logging.
