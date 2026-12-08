# System UI Policy (Android 7-16)

## Scope

- Status bar behavior is managed by `@capacitor/status-bar`.
- Edge-to-edge behavior is managed by `@capawesome/capacitor-android-edge-to-edge-support`.
- Insets are resolved at layout level (`ion-header`/utility classes), not with global `ion-content` top padding.

## Single Source Of Truth

- Runtime orchestration lives in `src/app/core/services/edge-to-edge.service.ts`.
- App bootstrap triggers the setup in `src/app/app.component.ts`.
- Native plugin config lives in `capacitor.config.ts`.

## Runtime Rules

1. Initialize system UI only on Android.
2. Initialize once per app lifecycle (idempotent service).
3. Apply:
  - `StatusBar.setOverlaysWebView({ overlay: true })`
  - `StatusBar.setStyle(...)` — follows the resolved theme (`Style.Light` when the app renders dark, for icon contrast; `Style.Dark` otherwise). `ThemeService` reapplies it whenever the resolved theme changes; the bar background stays static
  - `EdgeToEdge.enable()`
4. Never crash app startup on plugin failures (warn and continue).

## Insets Rules

- There is **no** global `ion-header` inset rule: the shared headers (`app-top-bar`, `app-back-header`) use fixed padding and the status bar overlays via `setOverlaysWebView({ overlay: true })`.
- Pages without a header must use `.safe-area-top-content` (`env(safe-area-inset-top)`).
- `ion-content` must not have global top inset compensation.
- Bottom inset remains via `env(safe-area-inset-bottom)` where needed (`ion-tab-bar`, `.safe-area-bottom`).

### Keyboard insets

- Runtime orchestration lives in `src/app/core/services/keyboard-insets.service.ts`, initialized from `AppComponent` next to the system UI setup.
- The service listens to `@capacitor/keyboard` on Android only and measures whether the WebView already resized for the IME. A native resize is never counted twice.
- Bottom-anchored UI consumes `--keyboard-inset-bottom` (lift) and `--keyboard-available-height` (free space above the composer). Both are unset while the keyboard is hidden. The comments composer and its suggestion panel follow this contract; Comment and Thread view share one component.
- The comments composer is `position: fixed` and uses `bottom: var(--keyboard-inset-bottom, 0px)`. A sticky composer drifts with scroll and is clamped by its containing block; fixed keeps it still at every scroll position, including the top of a Post with images. Do not add a second vertical transform.
- The comments thread reserves the measured composer height (`--comments-composer-height`, published by the component) plus `--keyboard-inset-bottom` in its bottom padding, so Reply mode and auto-grow cannot hide the last comment. Do not put that padding on `::part(scroll)`.
- The composer keeps 10px vertical padding at all times, including while the keyboard is open. Its separator is a full-viewport `::before` so the controls inside do not move. Its fixed `bottom` is exactly `--keyboard-inset-bottom`, with no extra margin: no gap above the keyboard when open and no dead strip below the row when closed.
- Do not add a second keyboard-height listener to a page: consume the variables instead.

## UI Guidelines For New Screens

- Use shared headers when possible:
  - `app-top-bar`
  - `app-back-header`
- If no header is present, set `class="safe-area-top-content"` on `ion-content`.
- Avoid screen-specific hardcoded values like `24px` for status bar spacing unless there is a documented OEM bug.
- Every new content region that loads asynchronously must bring its own **faithful skeleton** — it mimics the structure, order, and approximate dimensions of what it replaces (reference pattern: `app-profile-skeleton`). The terminal state is never a skeleton: either data, an actionable error (with Retry except 404), or not-found. Spinners are reserved for local operations (follow, avatar upload).

## Color Theme Ownership

- Appearance is a device-local preference: `system` (default, follows the OS), `light` or `dark`. It is chosen in `Settings > Appearance`, persisted through `AppStorageService` under `THEME_PREFERENCE`, and is not tied to the account (it survives logout).
- `ThemeService` is the single owner of the resolved theme. It toggles `ion-palette-dark` on `<html>`; `src/index.html` applies the saved value before the first paint on web. The system media query is watched only while the preference is `system`.
- `src/global.scss` imports Ionic's `dark.class.css` (not `dark.system.css`), so the class is the only switch.
- `src/theme/variables.scss` owns the semantic tokens: `--surfaceColor`, `--surfaceTextColor`, `--surfaceMutedColor`, `--surfaceBorderColor`. They resolve to the current light values in light mode and to navy/light neutrals under `:root.ion-palette-dark`.
- Component styles consume those tokens for app surfaces, text and borders. Do not pin an app surface to `--whiteColor`/`#fff` or app text to `--blackColor`/`--grayColor`/`--lightGrayColor`: those raw tokens stay fixed because Auth and Onboarding are navy in both themes.
- `src/theme/dark.scss` is the single place for dark-only overrides that cannot be expressed with tokens (Ionic's `--ion-color-base` on `ion-icon`, legacy inline styles, state colors). Comment why `!important` is needed: component-scoped selectors (`.class[_ngcontent-*]`) and inline declarations otherwise win.
- Text utility classes `blackColor*`/`grayColor*` are remapped globally in dark mode; `lightGrayColor*`/`darkGrayColor*` need their own selector because class attribute values are case-sensitive.
- Auth/onboarding screens keep `ion-content color="secondaryColor"` (navy in both themes) and their deliberate white text. Do not remap them to surface tokens.
- Skeletons, hover/focus states, Ionic color-backed items and overlays must be checked in both themes. Status hues stay inside their state; cyan remains the only action accent.

## Regression Checklist (Manual)

- Validate on Android API levels: 24, 26, 29, 31, 34, 35.
- Check each flow in light/dark theme:
  - App launch
  - Tabs navigation
  - Screen with shared header
  - Screen without header (using utility class)
  - Overlay/modal screens
  - Keyboard open/close on forms (Comment composer and Reply in a Thread view, with mention suggestions open)
- Confirm:
  - No content overlap with status bar
  - No double top spacing
  - Status bar icon contrast is readable
  - Bottom tab bar respects safe area
  - Color theme acceptance: no white-on-white or dark-on-navy text; app surfaces follow `--surface*`; cyan remains the only action accent; status colors stay inside their state; auth stays navy in both themes
