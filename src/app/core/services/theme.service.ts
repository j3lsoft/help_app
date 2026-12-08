import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import {
  DARK_THEME_CLASS,
  ResolvedTheme,
  ThemePreference,
  isThemePreference,
} from '../models/theme.model';
import { EdgeToEdgeService } from './edge-to-edge.service';
import { AppStorageService } from './storage/app-storage.service';
import { STORAGE_KEYS } from './storage/storage-keys';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Owns the user's ThemePreference and publishes the ResolvedTheme.
 *
 * The class on <html> is the single source of truth for CSS; this service
 * applies it synchronously so a manual choice takes effect without a reload.
 * The system media query is watched only while the preference is `system`.
 */
@Injectable({
  providedIn: 'root',
})
export class ThemeService implements OnDestroy {
  private readonly storage = inject(AppStorageService);
  private readonly edgeToEdge = inject(EdgeToEdgeService);

  readonly preference = signal<ThemePreference>('system');
  readonly resolvedTheme = signal<ResolvedTheme>(this.readSystemTheme());

  private mediaQuery: MediaQueryList | null = null;
  private initialized = false;

  private readonly onSystemThemeChange = (): void => {
    this.applyResolvedTheme();
  };

  /** Restores the stored preference. Safe to call more than once. */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    const stored = await this.storage.getString(STORAGE_KEYS.themePreference);
    this.preference.set(isThemePreference(stored) ? stored : 'system');
    this.applyPreference();
  }

  async setPreference(preference: ThemePreference): Promise<void> {
    if (!isThemePreference(preference)) {
      return;
    }

    const previous = this.preference();
    this.preference.set(preference);
    this.applyPreference();

    try {
      await this.storage.setString(STORAGE_KEYS.themePreference, preference);
    } catch (error) {
      // The UI must never show a theme that was not persisted.
      this.preference.set(previous);
      this.applyPreference();
      throw error;
    }
  }

  ngOnDestroy(): void {
    this.stopWatchingSystemTheme();
  }

  private applyPreference(): void {
    this.watchSystemThemeOnlyWhenNeeded();
    this.applyResolvedTheme();
  }

  private applyResolvedTheme(): void {
    const preference = this.preference();
    const resolved: ResolvedTheme =
      preference === 'system' ? this.readSystemTheme() : preference;

    this.resolvedTheme.set(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle(
        DARK_THEME_CLASS,
        resolved === 'dark'
      );
    }
    // Icon style follows the ResolvedTheme, never the (static) bar background.
    void this.edgeToEdge.updateStyleFromTheme();
  }

  private watchSystemThemeOnlyWhenNeeded(): void {
    this.stopWatchingSystemTheme();
    if (
      this.preference() !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mediaQuery = window.matchMedia(DARK_QUERY);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', this.onSystemThemeChange);
    } else {
      mediaQuery.addListener(this.onSystemThemeChange);
    }
    this.mediaQuery = mediaQuery;
  }

  private stopWatchingSystemTheme(): void {
    const mediaQuery = this.mediaQuery;
    if (!mediaQuery) {
      return;
    }

    if (typeof mediaQuery.removeEventListener === 'function') {
      mediaQuery.removeEventListener('change', this.onSystemThemeChange);
    } else {
      mediaQuery.removeListener(this.onSystemThemeChange);
    }
    this.mediaQuery = null;
  }

  private readSystemTheme(): ResolvedTheme {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return 'light';
    }
    return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
  }
}
