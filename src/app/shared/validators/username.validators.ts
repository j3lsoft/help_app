import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Canonical username shape, mirrored from the backend's `UsernameRules`:
 * 3–30 ASCII letters, digits, dots and underscores; no leading, trailing or
 * consecutive dots. Every surface that accepts a username (registration,
 * login, profile edit) must use these constants so they cannot drift apart.
 */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const USERNAME_PATTERN =
  /^(?!.*\.\.)(?!\.)(?!.*\.$)[a-zA-Z0-9._]+$/;

export function isValidUsername(value: string): boolean {
  const length = [...value].length;
  return (
    length >= USERNAME_MIN_LENGTH &&
    length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(value)
  );
}

/**
 * Validator for username format.
 * Only allows alphanumeric characters, dots, and underscores.
 * Cannot start or end with a dot, and cannot contain consecutive dots.
 * @returns Validator function
 */
/** Character set only, so dot-placement errors keep their own error code. */
const USERNAME_CHARS_PATTERN = /^[a-zA-Z0-9._]+$/;

export function usernameValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '');
    if (!value) {
      return null;
    }
    if (!USERNAME_CHARS_PATTERN.test(value)) {
      return { usernameFormat: true };
    }
    if (value.startsWith('.') || value.endsWith('.')) {
      return { usernameDot: true };
    }
    if (value.includes('..')) {
      return { usernameDot: true };
    }
    return null;
  };
}
