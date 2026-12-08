export type ThemePreference = 'system' | 'light' | 'dark';

export type ResolvedTheme = 'light' | 'dark';

/** Single preference-to-label mapping shared by the hub row and the selector. */
export const THEME_PREFERENCE_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

/** Class toggled on <html>; owned by ThemeService and read by CSS/system UI. */
export const DARK_THEME_CLASS = 'ion-palette-dark';

export function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}
