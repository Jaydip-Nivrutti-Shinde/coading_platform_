const Problem = require('../models/problem');
const Contest = require('../models/contest');
const Submission = require('../models/submissions');
const User = require('../models/user');
const { getLanguageById, submitBatch, submitToken } = require('../utils/problemUtility');
const { id, fail } = require('../utils/http');
const { validateParticipation } = require('../utils/contestScoring');
const { activeContest } = require('../utils/accessPolicy');
const { normalizeJudgeResults } = require('../utils/judgeResults');

const MAX_CODE_LENGTH = 100000;

function parseCodeRequest(body) {
  const code = body?.code;
  let language = typeof body?.language === 'string' ? body.language.trim().toLowerCase() : '';
  if (language === 'cpp') language = 'c++';
  if (typeof code !== 'string' || !code.trim() || code.length > MAX_CODE_LENGTH)
    fail(400, `Enter code up to ${MAX_CODE_LENGTH} characters`);
  if (!getLanguageById(language)) fail(400, 'Unsupported programming language');
  return { code, language, languageId: getLanguageById(language) };
}

async function contestForRequest(req, problemId) {
  const contestId = req.body?.contestId || null;
  const live = await activeContest(req.user);
  if (live && String(contestId) !== String(live._id))
    fail(409, 'Use the contest workspace to submit while your contest is live.');
  if (!contestId) {
    if (req.user.role !== 'admin' && await Contest.exists({ problems: problemId, endsAt: { $gt: new Date() } }))
      fail(403, 'This problem is reserved for its contest. Enter through the contest workspace.');
    return null;
  }
  if (req.user.role === 'admin') fail(403, 'Administrators cannot compete');
  return validateParticipation(contestId, req.user._id, problemId);
}

async function execute(problem, code, languageId, testCases) {
  if (!Array.isArray(testCases) || !testCases.length)
    fail(400, 'No test cases are configured for this problem');
  if (!process.env.JUDGE0_KEY) fail(503, 'Code judging is not configured');
  const submissions = await submitBatch(
    testCases.map((test) => ({
      source_code: code,
      language_id: languageId,
      stdin: test.input,
      expected_output: test.output,
    })),
  );
  if (
    !Array.isArray(submissions) ||
    submissions.length !== testCases.length ||
    submissions.some((item) => typeof item?.token !== 'string' || !item.token)
  )
    fail(502, 'The judge returned invalid submission tokens. Please try again.');
  const results = await submitToken(submissions.map((item) => item.token));
  return normalizeJudgeResults(results, testCases.length);
}

const submitCode = async (req, res) => {
  let submission;
  try {
    const problemId = id(req.params.id);
    const { code, language, languageId } = parseCodeRequest(req.body);
    const [contest, problem] = await Promise.all([
      contestForRequest(req, problemId),
      Problem.findById(problemId),
    ]);
    if (!problem) fail(404, 'Problem not found');
    if (!problem.hiddenTestCases?.length) fail(400, 'This problem has no judging tests');
    if (contest && new Date() >= contest.endsAt) fail(409, 'The contest has ended');

    const submittedAt = new Date();
    submission = await Submission.create({
      userId: req.user._id,
      problemId,
      contestId: contest?._id || null,
      code,
      language,
      createdAt: submittedAt,
      status: 'pending',
      testCasesTotal: problem.hiddenTestCases.length,
    });

    const outcome = await execute(problem, code, languageId, problem.hiddenTestCases);
    Object.assign(submission, {
      status: outcome.status,
      testCasesPassed: outcome.passed,
      runtime: outcome.runtimeMs,
      memory: outcome.memory,
      errorMessage: outcome.error,
      compilerOutput: outcome.compilerOutput,
      stderr: outcome.stderr,
      stdout: outcome.stdout,
      errorType: outcome.label,
    });
    await submission.save();
    if (outcome.accepted)
      await User.updateOne({ _id: req.user._id }, { $addToSet: { problemSolved: problemId } });

    return res.status(201).json({
      accepted: outcome.accepted,
      status: outcome.status,
      errorType: outcome.label,
      totalTestCases: outcome.total,
      passedTestCases: outcome.passed,
      runtime: outcome.runtimeMs,
      memory: outcome.memory,
      error: outcome.error || null,
      compilerOutput: outcome.compilerOutput || null,
      stderr: outcome.stderr || null,
      stdout: outcome.stdout,
    });
  } catch (error) {
    if (submission) {
      try {
        await Submission.updateOne(
          { _id: submission._id, status: 'pending' },
          {
            $set: {
              status: 'error',
              errorMessage: error.status ? error.message : 'Code judging failed. Please try again.',
              errorType: error.status >= 502 ? 'Judge Service Error' : 'Execution Error',
            },
          },
        );
      } catch {
        // Preserve the original execution failure for the response.
      }
    }
    return res.status(error.status || 502).json({
      message: error.status ? error.message : 'Code judging failed. Please try again.',
      ...(submission ? { submissionId: submission._id } : {}),
    });
  }
};

const runCode = async (req, res) => {
  try {
    const problemId = id(req.params.id);
    const { code, languageId } = parseCodeRequest(req.body);
    await contestForRequest(req, problemId);
    const problem = await Problem.findById(problemId)
      .select('visibleTestCases')
      .lean();
    if (!problem) fail(404, 'Problem not found');
    if (!problem.visibleTestCases?.length) fail(400, 'This problem has no visible test cases');
    const outcome = await execute(problem, code, languageId, problem.visibleTestCases);
    return res.status(200).json({
      success: outcome.accepted,
      status: outcome.status,
      errorType: outcome.label,
      testCases: outcome.tests.map((test, index) => ({
        ...test,
        stdin: problem.visibleTestCases[index].input,
        expected_output: problem.visibleTestCases[index].output,
        status_id: test.statusId,
      })),
      testCasesPassed: outcome.passed,
      totalTestCases: outcome.total,
      runtime: outcome.runtimeMs / 1000,
      runtimeMs: outcome.runtimeMs,
      memory: outcome.memory,
      errorMessage: outcome.error || null,
      compilerOutput: outcome.compilerOutput || null,
      stderr: outcome.stderr || null,
      stdout: outcome.stdout,
    });
  } catch (error) {
    return res.status(error.status || 502).json({
      message: error.status ? error.message : 'Code execution is temporarily unavailable.',
      errorType: error.status === 502 ? 'Judge Service Error' : 'Execution Error',
    });
  }
};

module.exports = { submitCode, runCode, parseCodeRequest };
