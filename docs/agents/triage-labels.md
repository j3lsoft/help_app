# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

This repo's tracker is **Linear** (workspace *Help Platform*, team `Help`, key `HELP`). The role strings below are team-scoped labels on the `Help` team and already exist — use them as-is, don't create duplicates. See `issue-tracker.md` for the tracker conventions.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

## Category labels

`/triage` expects a second, orthogonal axis: exactly one **category** per triaged issue. This repo's category labels are the workspace labels `Bug`, `Feature`, and `Improvement`. Apply one alongside the state label, not instead of it.

## Wayfinder labels

`/wayfinder` uses a separate family, created as team-scoped labels: `wayfinder:map`, plus `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, and `wayfinder:task` for child tickets.
