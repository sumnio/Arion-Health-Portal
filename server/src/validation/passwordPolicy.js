import { httpError } from '../utils/httpError.js';

export const PASSWORD_POLICY = Object.freeze({
  minCharacters: 12,
  maxBytes: 72,
});

const SPECIAL_CHARACTER = /[^\p{L}\p{N}\s]/u;

export function inspectPasswordPolicy(password) {
  const isString = typeof password === 'string';
  const characters = isString ? Array.from(password).length : 0;
  const bytes = isString ? Buffer.byteLength(password, 'utf8') : 0;
  return {
    valid: isString && characters >= PASSWORD_POLICY.minCharacters && bytes <= PASSWORD_POLICY.maxBytes
      && /\p{Lu}/u.test(password) && /\p{Ll}/u.test(password) && /\p{N}/u.test(password)
      && SPECIAL_CHARACTER.test(password),
    isString,
    characters,
    bytes,
    minCharacters: characters >= PASSWORD_POLICY.minCharacters,
    uppercase: isString && /\p{Lu}/u.test(password),
    lowercase: isString && /\p{Ll}/u.test(password),
    number: isString && /\p{N}/u.test(password),
    special: isString && SPECIAL_CHARACTER.test(password),
    withinByteLimit: bytes <= PASSWORD_POLICY.maxBytes,
  };
}

export function validatePasswordPolicy(password, { code = 'INVALID_INPUT' } = {}) {
  const result = inspectPasswordPolicy(password);
  if (!result.isString) throw httpError(400, code, 'password must be text.');
  if (!result.minCharacters) throw httpError(400, code, `password must contain at least ${PASSWORD_POLICY.minCharacters} characters.`);
  if (!result.uppercase) throw httpError(400, code, 'password must contain at least one uppercase letter.');
  if (!result.lowercase) throw httpError(400, code, 'password must contain at least one lowercase letter.');
  if (!result.number) throw httpError(400, code, 'password must contain at least one number.');
  if (!result.special) throw httpError(400, code, 'password must contain at least one special character.');
  if (!result.withinByteLimit) throw httpError(400, code, `password must not exceed ${PASSWORD_POLICY.maxBytes} UTF-8 bytes.`);
  return password;
}
