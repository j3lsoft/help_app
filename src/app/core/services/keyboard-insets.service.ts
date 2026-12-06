import { DOCUMENT } from '@angular/common';
import { LoggerService } from '@core/services/logger.service';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { Keyboard, KeyboardInfo } from '@capacitor/keyboard';

/**
 * Below this much growth the WebView has not resized: it is viewport noise
 * (browser chrome, a suggestion strip) and must not suppress the inset.
 */
const RESIZE_TOLERANCE_PX = 24;
/** Height of the composer band plus its gap, reserved above the suggestions. */
const COMPOSER_RESERVED_PX = 96;

export interface KeyboardViewportMetrics {
  /** `innerHeight` sampled while the keyboard was hidden. */
  restingLayoutHeight: number;
  /** `innerHeight - visualViewport.height` while the keyboard was hidden. */
  restingOverlap: number;
  layoutHeight: number;
  visualHeight: number;
  keyboardHeight: number;
}

/**
 * How far a bottom-anchored UI must be lifted. Android devices disagree on
 * whether the WebView resizes when the IME opens: if it already did, adding
 * the keyboard height again squashes the layout behind the keyboard. The
 * native resize always wins; only the uncovered remainder is compensated,
 * and the plugin height is used only when the viewport did not change.
 */
export function keyboardInsetBottom(metrics: KeyboardViewportMetrics): number {
  // What the visual viewport still hides is authoritative: it already
  // accounts for a WebView that resized, partially or completely. Only the
  // overlap that predates the keyboard (browser chrome) is discounted.
  const hidden = Math.max(
    0,
    metrics.layoutHeight - metrics.visualHeight - metrics.restingOverlap
  );
  const resized = metrics.restingLayoutHeight - metrics.layoutHeight;
  if (resized > RESIZE_TOLERANCE_PX || hidden > RESIZE_TOLERANCE_PX) {
    // Never add the plugin's height on top of a measured overlap: that is
    // the double lift that pushes the composer away from the keyboard.
    return Math.round(hidden);
  }
  // No observable viewport change: the plugin is the only source left.
  return Math.max(0, Math.round(metrics.keyboardHeight));
}

/** Space left above the composer for the mention/hashtag panel. */
export function keyboardAvailableHeight(
  visualHeight: number,
  insetBottom: number
): number {
  return Math.max(
    COMPOSER_RESERVED_PX,
    Math.round(visualHeight - insetBottom - COMPOSER_RESERVED_PX)
  );
}

/**
 * Android keyboard insets, measured rather than assumed. The plugin is
 * installed natively but this is its first consumer in the app: it publishes
 * two CSS custom properties so any bottom-anchored UI can follow the keyboard
 * without importing the plugin itself.
 *
 * - `--keyboard-inset-bottom`: px the layout still needs lifting; unset when
 *   the keyboard is hidden or the WebView already resized.
 * - `--keyboard-available-height`: px free above the composer while the
 *   keyboard is open; unset otherwise.
 */
@Injectable({
  providedIn: 'root',
})
export class KeyboardInsetsService {
  private readonly doc = inject(DOCUMENT);
  private readonly logger = inject(LoggerService);
  private readonly isAndroid = Capacitor.getPlatform() === 'android';
  private started = false;
  private restingLayoutHeight = 0;
  private restingOverlap = 0;
  private lastKeyboardHeight = 0;
  private handles: PluginListenerHandle[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => void this.dispose());
  }

  async initialize(): Promise<void> {
    if (!this.isAndroid || this.started) {
      return;
    }
    this.started = true;
    this.captureResting();
    try {
      const show = (info: KeyboardInfo): void => this.onShow(info);
      const hide = (): void => this.onHide();
      this.handles = await Promise.all([
        Keyboard.addListener('keyboardWillShow', show),
        Keyboard.addListener('keyboardDidShow', show),
        Keyboard.addListener('keyboardWillHide', hide),
        Keyboard.addListener('keyboardDidHide', hide),
      ]);
      window.addEventListener('resize', this.onResize);
    } catch (error) {
      this.logger.warn('Keyboard listeners failed', {
        context: 'KeyboardInsetsService',
        data: { error: String(error) },
      });
    }
  }

  private readonly onResize = (): void => {
    if (this.lastKeyboardHeight > 0) {
      this.onShow({ keyboardHeight: this.lastKeyboardHeight });
    }
  };

  private onShow(info: KeyboardInfo): void {
    const layoutHeight = window.innerHeight;
    const visualHeight = window.visualViewport?.height ?? layoutHeight;
    const inset = keyboardInsetBottom({
      restingLayoutHeight: this.restingLayoutHeight,
      restingOverlap: this.restingOverlap,
      layoutHeight,
      visualHeight,
      keyboardHeight: info.keyboardHeight,
    });
    // Some devices report 0 on `keyboardWillShow` and the real height on
    // `keyboardDidShow`: never overwrite a known height with the empty one.
    if (info.keyboardHeight > 0) {
      this.lastKeyboardHeight = info.keyboardHeight;
    }
    this.apply(inset, keyboardAvailableHeight(visualHeight, inset));
  }

  private onHide(): void {
    this.lastKeyboardHeight = 0;
    this.apply(0, null);
    this.captureResting();
  }

  private captureResting(): void {
    this.restingLayoutHeight = window.innerHeight;
    this.restingOverlap = Math.max(
      0,
      window.innerHeight - (window.visualViewport?.height ?? window.innerHeight)
    );
  }

  private apply(insetBottom: number, availableHeight: number | null): void {
    const root = this.doc.documentElement;
    if (insetBottom > 0) {
      root.style.setProperty('--keyboard-inset-bottom', `${insetBottom}px`);
    } else {
      root.style.removeProperty('--keyboard-inset-bottom');
    }
    if (availableHeight === null) {
      root.style.removeProperty('--keyboard-available-height');
    } else {
      root.style.setProperty('--keyboard-available-height', `${availableHeight}px`);
    }
  }

  private async dispose(): Promise<void> {
    window.removeEventListener('resize', this.onResize);
    const handles = this.handles;
    this.handles = [];
    await Promise.all(
      handles.map((handle) => handle.remove().catch(() => undefined))
    );
  }
}
