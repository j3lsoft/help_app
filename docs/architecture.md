# Architecture

How the help_app codebase is organized and wired together.

## Path aliases

Single-app structure using TypeScript path aliases:

- `@app/*` → `src/app/*`
- `@core/*` → `src/app/core/*` (shared services, guards, interceptors, error handling)
- `@shared/*` → `src/app/shared/*` (dumb components, pipes, utils, validators)
- `@features/*` → `src/app/features/*` (auth, home, profile, notifications, etc.)
- `@env/*` → `src/environments/*`

## Routing & lazy loading

Routes live in `src/app/app.routes.ts`; the router itself is wired with `provideRouter` (+ `withPreloading`) in `src/main.ts`, using standalone Angular 20 API:

- Root path redirects to `onboarding`
- Guards: `onboardingSeenGuard`, `authGuard`, `noAuthGuard`
- Each major feature (auth, home, profile, etc.) lazy-loads via `loadChildren` or `loadComponent`
- Tabs layout at `src/app/layout/tabs/tabs.page.ts`

## Bootstrap

`main.ts` is the single handshake point: it provides `AUTH_PROVIDERS`, `authInterceptor`, `errorInterceptor`, and the global `ErrorHandler`. Do not define these providers elsewhere — avoid redundant provider definitions.

Bootstrap uses `provideIonicAngular` and `IonicRouteStrategy`. Do not mix module-based routing — the app is standalone throughout.

## Environment files

- `src/environments/environment.ts` (dev) vs `environment.prod.ts` (prod)
- Production build auto-replaces via `fileReplacements` in the build config

## Social & relationship state

- `RelationshipService` is the single authority for the viewer's **Relationship** to every target user (the follow bit, `followsYou`, `isToggling`) and their **SocialCounts** (`followerCount` / `followingCount`), keyed by target user id.
- **Own profile** (`ProfilePage`) and **other users** (`UserProfilePage`) both call `RelationshipService.load(userId)`; an optimistic `toggle(userId)` moves the target's `followerCount` and the viewer's `followingCount`, rolling both back on failure.
- List pages (`FollowListPage`, home suggestions) read the store for button state; fetched relationship data enters the store once via `FollowService` → `RelationshipService.prime(...)`. Suggestions carry no server relationship, so they never prime.
- Store state is scoped to the session and cleared when the authenticated viewer changes.

## Canonical user model

Social features use `FollowUserDto` with API-aligned field names:

- `username` — handle used in routes (`user-profile/:username`)
- `displayName` — visible name in UI
- `avatarUrl` — profile image URL

All API → UI mapping goes through `SocialResponseAdapter`. Do not add per-page field remapping.

## Legacy template fields (do not use in new code)

| Legacy (template)          | Canonical (API) |
| -------------------------- | --------------- |
| `userName` (display)       | `displayName`   |
| `userAbout` / `userDetail` | `username`      |
| `userProfilePic`           | `avatarUrl`     |
| `userProfileName`          | `username`      |
| `userFullName`             | `displayName`   |

Screens under `src/app/screens/**` still use legacy naming. Note that some legacy names (`userProfilePic`, `userProfileName`, `userName`) also survive outside `screens/**` in the home story mock, message, and notifications features — do not copy them into new code.

Error handling for profile and social flows: pages inject the generic `ErrorFacade` (`src/app/core/errors/facades/error.facade.ts`) with the flow's error map (`PROFILE_ERROR_MAP` in `src/app/features/profile/errors/profile-error.config.ts`, `SOCIAL_ERROR_MAP` in `src/app/features/profile/errors/social-error.config.ts`). Services log errors and propagate `AppError`; they do not show toasts. See `docs/error-handling.md` for the full pipeline.
