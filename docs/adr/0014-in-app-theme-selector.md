# In-app theme selector with a local, class-based preference

Users can choose `System`, `Light` or `Dark` in `Settings > Appearance`. The choice is persisted on the device through `AppStorageService` (`THEME_PREFERENCE`) and deliberately not tied to the account, so it survives logout. `ThemeService` resolves the preference to a `ResolvedTheme` and toggles `ion-palette-dark` on `<html>`; the CSS reads that single class (Ionic's `dark.class.css` plus `:root.ion-palette-dark` blocks in `variables.scss` and `dark.scss`). The system media query is watched only while the preference is `system`, and the resolved theme also drives the status bar icon style. Auth and onboarding keep their navy surface in both themes.

## Considered Options

- **System-only (`prefers-color-scheme`)**: no toggle to maintain, but users cannot override a device setting they may not control, and QA cannot exercise both themes on one device.
- **Per-account preference**: follows the user across devices, but requires backend support and would change appearance on logout, contradicting the local-only scope agreed for this feature.
- **Class on `<html>` (chosen)**: one switch for Ionic tokens, the app's semantic `--surface*` tokens and component overrides. An inline script in `index.html` applies the stored value before the first paint on web, avoiding a flash of the wrong theme; on native the splash covers the async read.

## Consequences

- Any new dark-mode rule must live under the class selector, never under `@media (prefers-color-scheme: dark)`, or it will ignore a manual override.
- The web storage key is the Capacitor Preferences key (`CapacitorStorage.THEME_PREFERENCE`); the bootstrap script and `AppStorageService` must stay in sync on that prefix.
