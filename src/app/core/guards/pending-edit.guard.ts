import { CanDeactivateFn } from '@angular/router';

/**
 * Contract for components that may hold unsaved edits when their route is
 * left. `confirmDiscardEdit` resolves `true` to allow the navigation.
 */
export interface PendingEditHost {
  confirmDiscardEdit(): boolean | Promise<boolean>;
}

/**
 * Asks the active component before leaving a route with a pending edit.
 * Components opt in by implementing `PendingEditHost`; anything else is
 * allowed to leave untouched.
 */
export const pendingEditGuard: CanDeactivateFn<PendingEditHost> = (
  component
) => component?.confirmDiscardEdit?.() ?? true;
