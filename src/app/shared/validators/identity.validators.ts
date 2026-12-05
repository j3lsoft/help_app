import { AbstractControl, ValidationErrors } from '@angular/forms';
import { isValidUsername } from './username.validators';

/**
 * Validator that accepts either a valid email or a valid username.
 * Uses the canonical username rule, so handles accepted at registration
 * (including dots and 21–30 character names) also work at login.
 * Email: standard email format
 */
export function emailOrUsernameValidator(
  control: AbstractControl
): ValidationErrors | null {
  const value = control.value?.trim() || '';
  if (!value) return null;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (emailRegex.test(value) || isValidUsername(value)) {
    return null;
  }

  return { invalidEmailOrUsername: true };
}
