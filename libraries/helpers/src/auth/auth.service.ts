import { sign, verify } from 'jsonwebtoken';
import { hashSync, compareSync } from 'bcrypt';
import crypto from 'crypto';
// @ts-ignore
import EVP_BytesToKey from 'evp_bytestokey';
const algorithm = 'aes-256-cbc';
const { keyLength, ivLength } = crypto.getCipherInfo(algorithm);

function deriveLegacyKeyIv(secret: string) {
  const { keyLength, ivLength } = crypto.getCipherInfo(algorithm); // 32, 16
  const pass = Buffer.isBuffer(secret) ? secret : Buffer.from(secret ?? '', 'utf8');

  // evp_bytestokey: key length in **bits**, IV length in **bytes**
  const { key, iv } = EVP_BytesToKey(pass, null, keyLength * 8, ivLength, 'md5');

  if (key.length !== keyLength || iv.length !== ivLength) {
    throw new Error(`Derived wrong sizes (key=${key.length}, iv=${iv.length})`);
  }
  return { key, iv };
}

export function decrypt_legacy_using_IV(
  hexCiphertext: string,
  secret = process.env.JWT_SECRET
) {
  const { key, iv } = deriveLegacyKeyIv(secret);
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  const out = Buffer.concat([decipher.update(hexCiphertext, 'hex'), decipher.final()]);
  return out.toString('utf8');
}

export function encrypt_legacy_using_IV(utf8Plaintext: string) {
  const { key, iv } = deriveLegacyKeyIv(process.env.JWT_SECRET);
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const out = Buffer.concat([cipher.update(utf8Plaintext, 'utf8'), cipher.final()]);
  return out.toString('hex');
}
export class AuthService {
  static hashPassword(password: string) {
    return hashSync(password, 10);
  }
  static comparePassword(password: string, hash: string) {
    return compareSync(password, hash);
  }
  static signJWT(value: object) {
    return sign(value, process.env.JWT_SECRET!);
  }
  static verifyJWT(token: string) {
    return verify(token, process.env.JWT_SECRET!);
  }

  // Signs a token that is good for one job only (an emailed link). The
  // purpose claim keeps it from ever being accepted as a sign-in session.
  static signPurposeJWT(purpose: string, value: object, expiresIn: string) {
    return sign({ ...value, purpose }, process.env.JWT_SECRET!, {
      expiresIn,
    } as any);
  }

  static verifyPurposeJWT<T>(token: string, purpose: string): T | null {
    try {
      const payload = verify(token, process.env.JWT_SECRET!) as any;
      return payload?.purpose === purpose ? (payload as T) : null;
    } catch {
      return null;
    }
  }

  // A session token is a signed user. Tokens made for an emailed link (a
  // purpose claim, the older reset links that carried an expires date, or the
  // older activation links that carried a not-yet-activated user) are
  // refused, so a link can never be used as a login. A not-yet-activated
  // user can't use the app anyway, and activating hands out a new session.
  static verifySessionJWT<T extends { id?: unknown }>(token: string): T | null {
    const payload = verify(token, process.env.JWT_SECRET!) as any;
    if (!payload || typeof payload !== 'object') return null;
    if ('purpose' in payload || 'expires' in payload) return null;
    if (payload.activated === false) return null;
    return payload as T;
  }

  // Activation links sent before they had their own token carried the whole
  // signed, not-yet-activated user. They still activate, once.
  static verifyLegacyActivationJWT<T>(token: string): T | null {
    try {
      const payload = verify(token, process.env.JWT_SECRET!) as any;
      if (!payload || typeof payload !== 'object' || 'purpose' in payload) {
        return null;
      }
      return payload.activated === false ? (payload as T) : null;
    } catch {
      return null;
    }
  }

  // A token signed before the date (a user's sessionsValidAfter) is no longer
  // accepted. iat is in seconds
  static issuedBefore(payload: unknown, date?: Date | null) {
    if (!date) {
      return false;
    }

    const iat = (payload as { iat?: unknown } | null)?.iat;
    return typeof iat !== 'number' || iat < Math.floor(date.getTime() / 1000);
  }

  static fixedEncryption(value: string) {
    return encrypt_legacy_using_IV(value);
  }

  static fixedDecryption(hash: string) {
    return decrypt_legacy_using_IV(hash);
  }

  // Moves a stored value from an old JWT_SECRET to the current one. Returns
  // null when the value was not encrypted with the old secret.
  static reencrypt(hash: string, previousSecret: string) {
    try {
      const value = decrypt_legacy_using_IV(hash, previousSecret);
      // About 1 in 256 wrong keys still gives valid padding, but the result is
      // random bytes. Everything we store is plain text.
      // eslint-disable-next-line no-control-regex
      if (!value || /[\u0000-\u0008\u000e-\u001f\u007f\ufffd]/.test(value)) {
        return null;
      }
      return encrypt_legacy_using_IV(value);
    } catch {
      return null;
    }
  }
}
