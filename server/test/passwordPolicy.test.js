import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectPasswordPolicy, validatePasswordPolicy, PASSWORD_POLICY } from '../src/validation/passwordPolicy.js';

test('password policy accepts the minimum valid password', () => {
  const password = 'Abcdefghij1!';
  assert.equal(password.length, PASSWORD_POLICY.minCharacters);
  assert.equal(inspectPasswordPolicy(password).valid, true);
  assert.equal(validatePasswordPolicy(password), password);
});

test('password policy reports each missing requirement without exposing the password', () => {
  for (const password of ['', 'shortpassword', 'abcdefghijkl', 'ABCDEFGHIJKL', 'Abcdefghijkl', 'Abcdefghijk1']) {
    const result = inspectPasswordPolicy(password);
    assert.equal(result.valid, false);
    if (password) assert.equal(JSON.stringify(result).includes(password), false);
    assert.throws(() => validatePasswordPolicy(password), /password/);
  }
  assert.equal(inspectPasswordPolicy('Abcdefghij 1').special, false);
});

test('password policy measures UTF-8 bytes and never truncates', () => {
  const exactly72 = `${'A'.repeat(10)}${'a'.repeat(10)}${'1'.repeat(10)}${'!'.repeat(10)}${'x'.repeat(32)}`;
  assert.equal(Buffer.byteLength(exactly72), 72);
  assert.equal(inspectPasswordPolicy(`${exactly72}😀`).withinByteLimit, false);
  assert.equal(inspectPasswordPolicy(exactly72).valid, true);
  assert.throws(() => validatePasswordPolicy(`${exactly72}😀`), /72 UTF-8 bytes/);
});
