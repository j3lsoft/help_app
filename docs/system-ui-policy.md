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
  - `StatusBar.setStyle(...)` according to OS theme
  - `EdgeToEdge.enable()`
4. Never crash app startup on plugin failures (warn and continue).

## Insets Rules

- `ion-header` receives top inset globally via `env(safe-area-inset-top)`.
- Pages without a header must use `.safe-area-top-content`.
- `ion-content` must not have global top inset compensation.
- Bottom inset remains via `env(safe-area-inset-bottom)` where needed (`ion-tab-bar`, `.safe-area-bottom`).

## UI Guidelines For New Screens

- Use shared headers when possible:
  - `app-top-bar`
  - `app-back-header`
- If no header is present, set `class="safe-area-top-content"` on `ion-content`.
- Avoid screen-specific hardcoded values like `24px` for status bar spacing unless there is a documented OEM bug.

## Regression Checklist (Manual)

- Validate on Android API levels: 24, 26, 29, 31, 34, 35.
- Check each flow in light/dark theme:
  - App launch
  - Tabs navigation
  - Screen with shared header
  - Screen without header (using utility class)
  - Overlay/modal screens
  - Keyboard open/close on forms
- Confirm:
  - No content overlap with status bar
  - No double top spacing
  - Status bar icon contrast is readable
  - Bottom tab bar respects safe area