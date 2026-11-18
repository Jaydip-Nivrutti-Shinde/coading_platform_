const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const Block = require('../models/userBlock');
const { fail } = require('./http');
const privacyDefaults = {
  visibility: 'public',
  showActivity: false,
  showLocation: false,
  notifyContests: true,
};
const privacyOf = (user) => {
  const stored = user.privacy?.toObject?.() || user.privacy || {};
  const settings = { ...stored };
  delete settings.discoverable;
  delete settings.showConnections;
  delete settings.notifyFollows;
  return {
    ...privacyDefaults,
    ...settings,
    // Preserve the old audience limit after removing the follow relationship.
    visibility: settings.visibility === 'followers' ? 'private' : settings.visibility || privacyDefaults.visibility,
  };
};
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
async function blockedIds(userId) {
  const rows = await Block.find({
    $or: [{ blocker: userId }, { blocked: userId }],
  }).lean();
  return rows.map((r) =>
    String(r.blocker) === String(userId) ? r.blocked : r.blocker,
  );
}
async function profileAccess(user, viewerId) {
  if (String(user._id) === String(viewerId)) return true;
  if (
    await Block.exists({
      $or: [
        { blocker: user._id, blocked: viewerId },
        { blocker: viewerId, blocked: user._id },
      ],
    })
  )
    fail(404, 'User not found');
  const privacy = privacyOf(user);
  if (privacy.visibility === 'private') return false;
  return true;
}
function publicProfile(user, allowed = true) {
  const result = {
    _id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
  if (!allowed) return result;
  for (const key of ['bio', 'website', 'github', 'createdAt'])
    result[key] = user[key];
  if (privacyOf(user).showLocation) result.location = user.location;
  return result;
}
module.exports = {
  privacyDefaults,
  privacyOf,
  subscribed,
  activeContest,
  noExam,
  resourcesAllowed,
  blockedIds,
  profileAccess,
  publicProfile,
};
