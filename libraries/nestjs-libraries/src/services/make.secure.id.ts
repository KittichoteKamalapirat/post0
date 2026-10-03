import { randomInt } from 'crypto';

const alphabet =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const makeSecureId = (length: number) => {
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += alphabet.charAt(randomInt(alphabet.length));
  }
  return value;
};
