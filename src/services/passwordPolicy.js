export const PASSWORD_POLICY = Object.freeze({ minCharacters: 12, maxBytes: 72 });

export function inspectPasswordPolicy(password = '') {
  const value = typeof password === 'string' ? password : '';
  const characters = Array.from(value).length;
  const bytes = new TextEncoder().encode(value).length;
  return {
    characters,
    bytes,
    minCharacters: characters >= PASSWORD_POLICY.minCharacters,
    uppercase: /\p{Lu}/u.test(value),
    lowercase: /\p{Ll}/u.test(value),
    number: /\p{N}/u.test(value),
    special: /[^\p{L}\p{N}\s]/u.test(value),
    withinByteLimit: bytes <= PASSWORD_POLICY.maxBytes,
  };
}

export function isPasswordPolicyValid(password) {
  const result = inspectPasswordPolicy(password);
  return result.minCharacters && result.uppercase && result.lowercase && result.number && result.special && result.withinByteLimit;
}
