const router = require('express').Router();
const User = require('../models/user');
const Submission = require('../models/submissions');
const Problem = require('../models/problem');
const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const { profileStats } = require('../utils/profileStats');
const { route, id, fail } = require('../utils/http');
const {
  privacyOf,
  profileAccess,
  publicProfile,
} = require('../utils/accessPolicy');
router.use(require('../middlewares/userMiddleware'));
const publicFields =
  '_id firstName lastName bio location website github createdAt role privacy';

router.patch(
  '/me',
  route(async (req, res) => {
    const patch = {};
    for (const [key, max] of Object.entries({
      firstName: 20,
      lastName: 20,
      bio: 500,
      location: 100,
      website: 200,
      github: 200,
      timezone: 100,
    })) {
      if (req.body[key] === undefined) continue;
      if (
        typeof req.body[key] !== 'string' ||
        req.body[key].trim().length > max
      )
        fail(400, `Invalid ${key}`);
      patch[key] = req.body[key].trim();
    }
    if (patch.firstName !== undefined && patch.firstName.length < 3)
      fail(400, 'First name must have at least 3 characters');
    if (patch.lastName && patch.lastName.length < 3)
      fail(400, 'Last name must have at least 3 characters');
    for (const key of ['website', 'github'])
      if (patch[key]) {
        let url;
        try {
          url = new URL(patch[key]);
        } catch {
          fail(400, `${key} must be a valid https:// URL`);
        }
        if (!['https:', 'http:'].includes(url.protocol))
          fail(400, `${key} must use HTTP or HTTPS`);
      }
    if (patch.timezone !== undefined) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: patch.timezone });
      } catch {
        fail(400, 'Invalid timezone');
      }
    }
    const clearLastName = patch.lastName === '';
    if (clearLastName) delete patch.lastName;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: patch, ...(clearLastName ? { $unset: { lastName: 1 } } : {}) },
      { runValidators: true, returnDocument: 'after' },
    ).select('-password -problemSolved');
    res.json(user);
  }),
);

router.get(
  '/:userId',
  route(async (req, res) => {
    const userId =
      req.params.userId === 'me' ? req.user._id : id(req.params.userId);
    const own = String(userId) === String(req.user._id);
    const user = await User.findById(userId)
      .select(
        `${publicFields} timezone ${own ? 'email age subscription.expiresAt' : ''}`,
      )
      .lean();
    if (!user) fail(404, 'User not found');
    const allowed = await profileAccess(user, req.user._id);
    if (!allowed)
      return res.json({
        user: publicProfile(user, false),
        own: false,
        restricted: true,
        stats: null,
        recentSubmissions: [],
        contests: [],
      });
    const [
      submissions,
      problems,
      registrations,
    ] = await Promise.all([
      Submission.find({ userId })
        .select('problemId language status createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Problem.find().select('title difficulty tags').lean(),
      Registration.find({ userId }).select('contestId').lean(),
    ]);
    const contests = await Contest.find({
      _id: { $in: registrations.map((r) => r.contestId) },
    })
      .select('title startsAt endsAt resultsPublished results')
      .sort({ startsAt: -1 })
      .lean();
    const contestHistory = contests.map((c) => ({
      _id: c._id,
      title: c.title,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      resultsPublished: c.resultsPublished,
      result: c.resultsPublished
        ? c.results.find((r) => String(r.userId) === String(userId)) || null
        : null,
    }));
    res.json({
      user: own ? user : publicProfile(user),
      own,
      activityPrivate: !own && !privacyOf(user).showActivity,
      stats:
        own || privacyOf(user).showActivity
          ? profileStats(submissions, problems, user.timezone)
          : null,
      recentSubmissions:
        own || privacyOf(user).showActivity
          ? submissions.slice(0, 15).map((s) => ({
              ...s,
              problem:
                problems.find((p) => String(p._id) === String(s.problemId)) ||
                null,
            }))
          : [],
      contests: own || privacyOf(user).showActivity ? contestHistory : [],
    });
  }),
);
module.exports = router;
