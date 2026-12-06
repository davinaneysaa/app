import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/password.js';

test('hashPassword creates a salted scrypt hash without plaintext', () => {
  const hash = hashPassword('rahasia123');

  assert.match(hash, /^scrypt:[0-9a-f]+:[0-9a-f]+$/);
  assert.doesNotMatch(hash, /rahasia123/);
  assert.notEqual(hash, hashPassword('rahasia123'));
});

test('verifyPassword accepts the correct password and rejects a wrong one', () => {
  const hash = hashPassword('rahasia123');

  assert.equal(verifyPassword('rahasia123', hash), true);
  assert.equal(verifyPassword('salah', hash), false);
});

test('verifyPassword rejects malformed or empty stored hashes', () => {
  assert.equal(verifyPassword('rahasia123', ''), false);
  assert.equal(verifyPassword('rahasia123', 'plaintext'), false);
  assert.equal(verifyPassword('rahasia123', 'scrypt'), false);
});
