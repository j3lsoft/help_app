import { FormControl } from '@angular/forms';
import { emailOrUsernameValidator } from './identity.validators';

describe('emailOrUsernameValidator', () => {
  function validate(value: string) {
    return emailOrUsernameValidator(new FormControl(value));
  }

  for (const username of [
    'martina.gomez',
    'diego.fernandez',
    'lucia.romero',
  ]) {
    it(`accepts the dotted username ${username}`, () => {
      expect(validate(username)).toBeNull();
    });
  }

  it('accepts a username longer than 20 characters', () => {
    expect(validate('a'.repeat(21))).toBeNull();
  });

  it('accepts an email address', () => {
    expect(validate('martina@example.com')).toBeNull();
  });

  for (const username of [
    '.martina',
    'martina.',
    'martina..gomez',
    'ab',
    'a'.repeat(31),
    'mar tina',
  ]) {
    it(`rejects the invalid username ${username}`, () => {
      expect(validate(username)).toEqual({ invalidEmailOrUsername: true });
    });
  }
});
