# Help App

Help! is a social network for seeking and giving help across Mind, Body, and Soul — an Ionic 8 + Angular 20 (standalone) mobile app shipped through Capacitor 8, with a chronological feed, image-first posts, follows, likes, and public profiles for people and vetted wellness experts.

## Quick start

```bash
node --version    # must be v22 (see .node-version)
pnpm install      # package manager: pnpm
pnpm start        # dev server at http://localhost:4200
```

## Scripts

| Command            | What it does                                       |
| ------------------ | -------------------------------------------------- |
| `pnpm start`       | Dev server (http://localhost:4200)                  |
| `pnpm run build`   | Production build → `www/`                           |
| `pnpm run watch`   | Incremental build (development config)              |
| `pnpm test`        | Unit tests (Karma + Jasmine, ChromeHeadless)        |
| `pnpm run lint`    | ESLint on `src/**/*.ts` and `src/**/*.html`         |

Single test file: `ng test --include="src/app/features/auth/**/*.spec.ts"`

## Project structure

Single-app structure with TypeScript path aliases:

| Alias         | Points to            | Holds                                       |
| ------------- | -------------------- | ------------------------------------------- |
| `@app/*`      | `src/app/*`          | App composition                             |
| `@core/*`     | `src/app/core/*`     | Services, guards, interceptors, error handling |
| `@shared/*`   | `src/app/shared/*`   | Dumb components, pipes, utils, validators   |
| `@features/*` | `src/app/features/*` | auth, home, posts, profile, …               |
| `@env/*`      | `src/environments/*` | Dev/prod environment files                  |

Details (routing, bootstrap, social state, canonical user model): [`docs/architecture.md`](docs/architecture.md).

## Documentation map

| File | Read when... |
| ---- | ------------ |
| [`docs/architecture.md`](docs/architecture.md) | touching routing, bootstrap, environment files, the social graph, or field naming |
| [`docs/conventions.md`](docs/conventions.md) | creating components, styles, or templates |
| [`docs/testing.md`](docs/testing.md) | writing or updating specs |
| [`docs/quirks.md`](docs/quirks.md) | working with the pre-integrated Capacitor plugins |
| [`docs/error-handling.md`](docs/error-handling.md) | touching **any** error flow (before writing code) |
| [`docs/logger.md`](docs/logger.md) | logging anything |
| [`docs/upload.md`](docs/upload.md) | uploading media (presign flow, limits, retry) |
| [`docs/system-ui-policy.md`](docs/system-ui-policy.md) | working on status bar, edge-to-edge, insets, or any Android UI behavior |
| [`docs/adr/`](docs/adr/) + [`GLOSSARY.md`](GLOSSARY.md) | probing *why* a decision was made; naming any domain concept |

Domain vocabulary lives in [`GLOSSARY.md`](GLOSSARY.md); product decisions in [`docs/adr/`](docs/adr/); design tokens in `src/theme/variables.scss` and `src/global.scss`.

## Contributing

- Commit messages: conventional commits in English (`feat(likes): ...`), matching the existing history.
- Tickets and specs live in **Linear** (workspace *Help Platform*, team `Help`, project `Help Frontend`) — see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md).
- Error handling is formalized: read [`docs/error-handling.md`](docs/error-handling.md) before touching any error flow. `src/app/screens/**` (the licensed template screens) is excluded from those rules.
