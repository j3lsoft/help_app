import { FormControl } from '@angular/forms';
import {
  isValidUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  usernameValidator,
} from './username.validators';

describe('username rules', () => {
  const dottedUsernames = [
    'martina.gomez',
    'diego.fernandez',
    'lucia.romero',
  ];

  it('mirrors the backend length bounds', () => {
    expect(USERNAME_MIN_LENGTH).toBe(3);
    expect(USERNAME_MAX_LENGTH).toBe(30);
  });

  for (const username of dottedUsernames) {
    it(`accepts ${username} as a valid username`, () => {
      expect(isValidUsername(username)).toBeTrue();
      expect(USERNAME_PATTERN.test(username)).toBeTrue();
      expect(usernameValidator()(new FormControl(username))).toBeNull();
    });
  }

  it('rejects leading, trailing and consecutive dots', () => {
    expect(isValidUsername('.martina')).toBeFalse();
    expect(isValidUsername('martina.')).toBeFalse();
    expect(isValidUsername('martina..gomez')).toBeFalse();
  });

  it('rejects out-of-bounds lengths', () => {
    expect(isValidUsername('ab')).toBeFalse();
    expect(isValidUsername('a'.repeat(31))).toBeFalse();
  });

  it('keeps a separate error code for misplaced dots', () => {
    expect(usernameValidator()(new FormControl('.martina'))).toEqual({
      usernameDot: true,
    });
  });
});
