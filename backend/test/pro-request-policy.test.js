const test = require('node:test');
const assert = require('node:assert/strict');
const { COOLDOWN_MS, cooldownFrom } = require('../src/utils/proRequestPolicy');

test('uses an exact 72-hour server timestamp cooldown', () => {
  const rejectedAt = new Date('2026-01-01T00:00:00.000Z');
  const cooldown = cooldownFrom(rejectedAt, rejectedAt.getTime());
  assert.equal(COOLDOWN_MS, 72 * 60 * 60 * 1000);
  assert.equal(cooldown.availableAt.toISOString(), '2026-01-04T00:00:00.000Z');
  assert.equal(cooldown.remainingMs, COOLDOWN_MS);
});

test('allows another request at and after the cooldown expiry', () => {
  const rejectedAt = new Date('2026-01-01T00:00:00.000Z');
  assert.equal(cooldownFrom(rejectedAt, rejectedAt.getTime() + COOLDOWN_MS).remainingMs, 0);
  assert.equal(cooldownFrom(rejectedAt, rejectedAt.getTime() + COOLDOWN_MS + 1).remainingMs, 0);
});

test('ignores missing or invalid rejection timestamps', () => {
  assert.equal(cooldownFrom(null), null);
  assert.equal(cooldownFrom('invalid'), null);
});
