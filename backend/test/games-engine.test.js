const test = require('node:test');
const assert = require('node:assert/strict');
const { catalog, createGame, act, view, expressionValue } = require('../src/games/engine');

test('every catalog game creates a safe public state', () => {
  for (const game of catalog) {
    const state = createGame(game.id, 1000);
    const publicState = view(game.id, state, 1000);
    assert.equal(state.status, 'active');
    assert.equal(Object.hasOwn(publicState, 'solution'), false);
    if (publicState.question) assert.equal(Object.hasOwn(publicState.question, 'answer'), false);
  }
});

test('expression game validates exact numbers and rejects unsafe expressions', () => {
  assert.equal(expressionValue('3 * 4 + 3 * 4', [3, 3, 4, 4]), 24);
  assert.throws(() => expressionValue('3 + 3 + 3 + 4', [3, 3, 4, 4]), { status: 400 });
  assert.throws(() => expressionValue('4 / (3 - 3) + 3 + 4', [3, 3, 4, 4]), { status: 400 });
  assert.throws(() => expressionValue('process.exit()', [3, 3, 4, 4]), { status: 400 });
});

test('math maze accepts adjacent unique moves and completes only at its goal', () => {
  let state = createGame('math-maze');
  for (const index of [1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12])
    state = act('math-maze', state, { type: 'cell', index });
  assert.equal(state.status, 'won');
  assert.equal(state.path.length, 16);
  assert.throws(() => act('math-maze', state, { type: 'reset' }), { status: 409 });
});
