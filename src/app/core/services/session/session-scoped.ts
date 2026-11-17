import { inject, InjectionToken } from '@angular/core';

/**
 * State that belongs to one Viewer's session and must die with it: the Feed
 * mutation log, the comments cache, the Composer draft. Stores register
 * themselves at construction time and `AuthService.performLogout` resets
 * every registered store, so no logout path (explicit menu, conclusive 401
 * from the interceptor, password reset) can forget one.
 */
export interface SessionScoped {
  /** Clears every trace of the session (called once per logout). */
  reset(): void;
}

export const SESSION_SCOPED_STORES = new InjectionToken<SessionScoped[]>(
  'SESSION_SCOPED_STORES',
  { factory: () => [] }
);

/**
 * Registers a store so any logout resets it. Call once, from the store's own
 * constructor (it must run inside the injection context).
 */
export function registerSessionScoped(store: SessionScoped): void {
  inject(SESSION_SCOPED_STORES).push(store);
}
