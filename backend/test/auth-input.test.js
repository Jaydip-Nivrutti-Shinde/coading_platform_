const test = require('node:test');
const assert = require('node:assert/strict');
const { registrationFields } = require('../src/controllers/userAuthent');

test('normalizes registration names and email before persistence', () => {
  assert.deepEqual(
    registrationFields({
      firstName: '  Ada  ',
      email: ' ADA@example.com ',
      password: 'Correct-Horse-7!'
    }),
    { firstName: 'Ada', email: 'ada@example.com', password: 'Correct-Horse-7!' },
  );
});

test('rejects invalid names, emails, and weak or oversized passwords', () => {
  for (const data of [
    { firstName: 'Al', email: 'ada@example.com', password: 'Correct-Horse-7!' },
    { firstName: 'Ada', email: 'invalid', password: 'Correct-Horse-7!' },
    { firstName: 'Ada', email: 'ada@example.com', password: 'password' },
    { firstName: 'Ada', email: 'ada@example.com', password: `A1!${'a'.repeat(130)}` },
  ]) {
    assert.throws(() => registrationFields(data), { status: 400 });
  }
});
