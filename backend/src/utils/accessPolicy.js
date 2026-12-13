const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const { fail } = require('./http');
const subscribed = (user) =>
  user.role === 'admin' ||
  !!(
    user.subscription?.expiresAt &&
    new Date(user.subscription.expiresAt) > new Date()
  );
async function activeContest(user) {
  if (user.role === 'admin') return null;
  const registrations = await Registration.find({ userId: user._id })
    .select('contestId')
    .lean();
  return Contest.findOne({
    _id: { $in: registrations.map((r) => r.contestId) },
    startsAt: { $lte: new Date() },
    endsAt: { $gt: new Date() },
  })
    .select('_id title startsAt endsAt problems')
    .sort({ endsAt: 1 })
    .lean();
}
async function noExam(user) {
  if (await activeContest(user))
    fail(403, 'This feature is disabled while your contest is live.');
}
async function resourcesAllowed(user, problemId) {
  await noExam(user);
  if (
    user.role !== 'admin' &&
    (await Contest.exists({ problems: problemId, endsAt: { $gt: new Date() } }))
  )
    fail(403, 'Learning resources are locked until this contest ends.');
  if (!subscribed(user))
    fail(
      402,
      'An active Pro subscription is required for solutions and videos.',
    );
}
function publicProfile(user) {
  const result = {
    _id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
  for (const key of ['bio', 'website', 'github', 'createdAt'])
    result[key] = user[key];
  return result;
}
module.exports = {
  subscribed,
  activeContest,
  noExam,
  resourcesAllowed,
  publicProfile,
};
