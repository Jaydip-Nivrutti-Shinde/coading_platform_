const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeJudgeResults } = require('../src/utils/judgeResults');

test('normalizes accepted batches and resource usage', () => {
  const result = normalizeJudgeResults(
    [
      { status_id: 3, time: '0.012', memory: 512, stdout: '1\n' },
      { status_id: '3', time: '0.008', memory: 768, stdout: '2\n' },
    ],
    2,
  );

  assert.equal(result.accepted, true);
  assert.equal(result.status, 'accepted');
  assert.equal(result.passed, 2);
  assert.equal(result.runtimeMs, 20);
  assert.equal(result.memory, 768);
});

test('preserves compiler diagnostics and reports partial success', () => {
  const result = normalizeJudgeResults(
    [
      { status_id: 3 },
      { status_id: 6, compile_output: 'main.cpp:5: error: expected ;', stderr: 'compiler stderr' },
    ],
    2,
  );

  assert.equal(result.accepted, false);
  assert.equal(result.status, 'compilation_error');
  assert.equal(result.label, 'Compilation Error');
  assert.equal(result.passed, 1);
  assert.match(result.error, /main.cpp:5/);
  assert.equal(result.compilerOutput, 'main.cpp:5: error: expected ;');
});

test('classifies timeouts and rejects malformed batches', () => {
  assert.equal(normalizeJudgeResults([{ status_id: 5 }], 1).status, 'time_limit');
  assert.throws(() => normalizeJudgeResults([], 1), { status: 502 });
  assert.throws(() => normalizeJudgeResults([{ status_id: 1 }], 1), { status: 502 });
});
