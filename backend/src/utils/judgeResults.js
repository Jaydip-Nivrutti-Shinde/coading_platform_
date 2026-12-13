const statusLabels = {
  3: ['accepted', 'Accepted'],
  4: ['wrong', 'Wrong Answer'],
  5: ['time_limit', 'Time Limit Exceeded'],
  6: ['compilation_error', 'Compilation Error'],
  7: ['runtime_error', 'Runtime Error (SIGSEGV)'],
  8: ['runtime_error', 'Runtime Error (SIGXFSZ)'],
  9: ['runtime_error', 'Runtime Error (SIGFPE)'],
  10: ['runtime_error', 'Runtime Error (SIGABRT)'],
  11: ['runtime_error', 'Runtime Error (NZEC)'],
  12: ['runtime_error', 'Runtime Error'],
  13: ['internal_error', 'Judge Internal Error'],
  14: ['execution_error', 'Execution Format Error'],
};
const diagnosticText = (value) =>
  typeof value === 'string' ? value.slice(0, 20000) : '';

function normalizeJudgeResults(results, expectedCount) {
  if (!Array.isArray(results) || results.length !== expectedCount || expectedCount < 1)
    throw Object.assign(new Error('Judge returned an incomplete result set'), { status: 502 });

  const tests = results.map((result) => {
    const statusId = Number(result?.status_id);
    if (!Number.isInteger(statusId) || !statusLabels[statusId])
      throw Object.assign(new Error('Judge returned a malformed test result'), { status: 502 });
    const [status, label] = statusLabels[statusId];
    return {
      statusId,
      status,
      label,
      passed: statusId === 3,
      stdout: diagnosticText(result.stdout),
      stderr: diagnosticText(result.stderr),
      compilerOutput: diagnosticText(result.compile_output),
      message: diagnosticText(result.message),
      runtimeMs: Math.round((Number.parseFloat(result.time) || 0) * 1000),
      memory: Number.isFinite(Number(result.memory)) ? Number(result.memory) : 0,
    };
  });

  const failed = tests.find((test) => !test.passed);
  const totalRuntimeMs = tests.reduce((sum, test) => sum + test.runtimeMs, 0);
  return {
    status: failed?.status || 'accepted',
    label: failed?.label || 'Accepted',
    accepted: !failed,
    passed: tests.filter((test) => test.passed).length,
    total: tests.length,
    runtimeMs: totalRuntimeMs,
    memory: Math.max(0, ...tests.map((test) => test.memory)),
    error: failed
      ? failed.compilerOutput || failed.stderr || failed.message || failed.label
      : '',
    compilerOutput: failed?.compilerOutput || '',
    stderr: failed?.stderr || '',
    stdout: failed?.stdout || '',
    tests,
  };
}

module.exports = { normalizeJudgeResults, statusLabels };
