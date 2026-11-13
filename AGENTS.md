# AGENTS.md

help_app — a social media app built with Ionic 8 (mobile UI) + Angular 20 (standalone) + Capacitor 8 (native plugins).

## Essentials

- **Node v22** (see `.node-version`); package manager: **pnpm** — install with `pnpm install`
- **Path aliases**: `@app/*` `@core/*` `@shared/*` `@features/*` `@env/*` → see `docs/architecture.md`
- **Error handling is formalized** — read `docs/error-handling.md` before touching errors
- Testing: colocated `*.spec.ts`, Karma + Jasmine, ChromeHeadless — see `docs/testing.md`

## Developer Commands

```bash
pnpm install            # Install dependencies
pnpm start              # Dev server (http://localhost:4200)
pnpm run build          # Production build → www/
pnpm run watch          # Incremental build (development config)
pnpm test               # Run tests (watch mode, ChromeHeadless)
pnpm run lint           # Run ESLint on src/**/*.ts and src/**/*.html
```

Single test file: `ng test --include="src/app/features/auth/**/*.spec.ts"`

## Reference docs

Read the relevant file before working in its area:

- `docs/architecture.md` — path aliases, routing/lazy loading, bootstrap, environment files
- `docs/conventions.md` — component naming, OnPush, styles, linting
- `docs/testing.md` — test conventions and specs that must stay in sync
- `docs/quirks.md` — Capacitor plugin gotchas
- `docs/error-handling.md` — error pipeline, validation, logging, PR checklist
- `docs/logger.md` — `LoggerService` API, levels, sanitization
- `docs/system-ui-policy.md` — UI/UX standards, platform quirks, accessibility
- `docs/upload.md` — file upload flows, restrictions, progress tracking
- `docs/adr/` + `GLOSSARY.md` — architecture decisions and domain vocabulary

## When to Ask

Ask the user (or check git history) if:

- Branch/PR conventions are unclear
- Mobile-specific platform requirements for a feature are not documented
- Existing backend API contracts or field naming are not visible in types

Do not ask about generic Ionic or Capacitor usage — refer to their official docs.

## Agent skills

### Issue tracker

Issues live in Linear (workspace Help Platform, team `Help`, project
`Help Frontend`). See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles, identical label strings, already created as
team-scoped Linear labels (`needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
