# Issue tracker: Linear

Issues and specs for this repo live in Linear. Use the `linear-project` MCP tools for all operations — there is no CLI step and no local file to write.

## Workspace

- **Workspace**: Help Platform — https://linear.app/help-platform
- **Team**: `Help` (key `HELP`, id `efe0780c-5e99-4021-aa28-09daca6e791c`)
- **This repo's project**: `Help Frontend` (`P-HELP-2`). The sibling project `Help Backend` (`P-HELP-1`) is a different codebase; don't file frontend work there.
- **Issue identifiers**: `HELP-<n>` (e.g. `HELP-21`). Pass identifiers, not UUIDs, wherever a tool accepts `id`.
- **Statuses**: `Backlog`, `Todo`, `In Progress`, `Done`, `Canceled`, `Duplicate`.

## Conventions

- **Create**: `save_issue` with `team: "Help"`, `title`, `description`, and `project: "Help Frontend"`. Omit `id` on create.
- **Read**: `get_issue` with the `HELP-<n>` identifier. Pass `includeRelations: true` when you need the blocking edges.
- **List**: `list_issues` filtered by `team`, `project`, `state`, `label`, or `assignee`. Use `assignee: "me"` for my work and `assignee: "null"` for unassigned.
- **Comment**: `save_comment` with `issueId`. Comments are Markdown and, on issues, become top-level threads.
- **Apply / remove labels**: `addLabels` / `removeLabels` on `save_issue`. These are append-only and cannot be combined with a team change.
- **Define a label**: `save_issue_label`. Triage labels are team-scoped to `Help`, so pass `teamId`.
- **Close**: `save_issue` with `state: "Done"`. Use `Canceled` for rejected and `Duplicate` for duplicates.
- **Assign**: `save_issue` with `assignee: "me"`. The field is `assignee`, **not** `assigneeId`.
- **Blocking**: `blockedBy` and `blocks` on `save_issue`, both append-only and both accepting `HELP-<n>` identifiers. This is the native dependency relationship — use it instead of writing a "Blocked by" line in the body.

Create issues in dependency order (blockers first) so each ticket's edges can reference a real identifier.

## Pull requests as a triage surface

**PRs as a request surface: no.** `/triage` reads this flag. When the repo starts treating external pull requests as feature requests, flip this to `yes` and describe how to query Linear's diffs for this repository.

## Categories and states

Every triaged issue carries exactly one **category** and one **state**.

- Categories: `Bug`, `Feature`, `Improvement` (workspace labels).
- States: the five triage roles in `triage-labels.md`.

## When a skill says "publish to the issue tracker"

Create a Linear issue with `save_issue`. Apply the `ready-for-agent` triage label unless the skill or the maintainer says otherwise.

## When a skill says "fetch the relevant ticket"

Call `get_issue` with the identifier the user gave (or the one the skill is working from). Use `includeRelations: true` when blocking matters.

## Wayfinding operations

Used by `/wayfinder`. The **map** is one issue carrying the `wayfinder:map` label; its tickets are **child issues**.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: an issue with `parentId` set to the map, so it renders as a sub-issue. Record the ticket type with a `wayfinder:<type>` label (`research`, `prototype`, `grilling`, `task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: the tracker's **native** dependency relationship, via `blockedBy` / `blocks` on `save_issue`. This is essential — it renders the frontier visually in Linear's own UI. A ticket is **unblocked** when every ticket blocking it is `Done` or `Canceled`.
- **Frontier**: list the map's open children, then drop any with an open blocker or an assignee. First by identifier wins.
- **Claim**: `save_issue` with `assignee: "me"` — the session's first write.
- **Resolve**: `save_comment` with the answer, then `save_issue` with `state: "Done"`, then append a context pointer (gist + link) to the map's Decisions-so-far.

The user may run unblocked tickets in parallel, so expect other sessions to be editing the same issues concurrently.
