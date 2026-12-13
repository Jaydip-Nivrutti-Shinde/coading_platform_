const mongoose = require('mongoose');
const router = require('express').Router();
const User = require('../models/user');
const Event = require('../models/subscriptionEvent');
const ProRequest = require('../models/proRequest');
const Notification = require('../models/notification');
const { subscribed } = require('../utils/accessPolicy');
const { notify } = require('../utils/notifications');
const { route, id, fail } = require('../utils/http');
const { cooldownFrom } = require('../utils/proRequestPolicy');

router.use(require('../middlewares/userMiddleware'));

function mapTransactionError(error) {
  if (error.code === 20 || /transaction numbers are only allowed|replica set/i.test(error.message || ''))
    return Object.assign(new Error('This action requires MongoDB transaction support. Configure the database as a replica set.'), { status: 503 });
  return error;
}

async function latestRequest(userId) {
  return ProRequest.findOne({ userId }).sort({ createdAt: -1 }).lean();
}

router.get(
  '/me',
  route(async (req, res) => {
    const [latest, lastRejection] = await Promise.all([
      latestRequest(req.user._id),
      ProRequest.findOne({ userId: req.user._id, status: 'REJECTED' })
        .sort({ rejectedAt: -1 })
        .lean(),
    ]);
    const cooldown = cooldownFrom(lastRejection?.rejectedAt);
    const remainingMs = cooldown?.remainingMs || 0;
    res.json({
      active: subscribed(req.user),
      serverTime: new Date(),
      expiresAt: req.user.subscription?.expiresAt || null,
      activation: 'admin-approval',
      request: latest
        ? {
            _id: latest._id,
            status: latest.status,
            createdAt: latest.createdAt,
            moderatedAt: latest.moderatedAt,
            rejectedAt: latest.rejectedAt,
          }
        : null,
      cooldown: remainingMs > 0 ? cooldown : null,
      canRequest:
        !subscribed(req.user) && latest?.status !== 'PENDING' && remainingMs === 0,
      features: ['Reference solutions', 'Video editorials'],
    });
  }),
);

router.post(
  '/requests',
  route(async (req, res) => {
    if (subscribed(req.user)) fail(409, 'Your Pro access is already active.');
    await ProRequest.init();
    const pending = await ProRequest.exists({
      userId: req.user._id,
      status: 'PENDING',
    });
    if (pending) fail(409, 'You already have a pending Pro request.');

    const lastRejection = await ProRequest.findOne({
      userId: req.user._id,
      status: 'REJECTED',
    })
      .sort({ rejectedAt: -1 })
      .select('rejectedAt')
      .lean();
    const cooldown = cooldownFrom(lastRejection?.rejectedAt);
    if (cooldown?.remainingMs > 0)
      fail(429, `You can request Pro again after ${cooldown.availableAt.toISOString()}.`);

    const admins = await User.find({ role: 'admin' }).select('_id').lean();
    if (!admins.length) fail(503, 'Pro requests cannot be submitted because no administrator account is configured.');
    let request;
    try {
      request = await ProRequest.create({ userId: req.user._id });
    } catch (error) {
      if (error.code === 11000)
        fail(409, 'You already have a pending Pro request.');
      throw error;
    }

    const notificationResults = await Promise.allSettled(admins.map((admin) =>
      notify({
        key: `pro-request:${request._id}:admin:${admin._id}`,
        userId: admin._id,
        type: 'pro-request',
        title: 'New Pro membership request',
        message: `${req.user.firstName} ${req.user.lastName || ''}`.trim(),
        href: `/admin/subscriptions?request=${request._id}`,
      }),
    ));
    for (const result of notificationResults) {
      if (result.status === 'rejected') {
        // The request is already saved and visible in the admin request list.
        console.error('Pro request notification failed:', result.reason?.message);
      }
    }
    res.status(201).json({ request, message: 'Your Pro request was submitted.' });
  }),
);

router.use((req, res, next) =>
  req.user.role === 'admin'
    ? next()
    : res.status(403).json({ message: 'Administrator access is required' }),
);

router.get(
  '/requests',
  route(async (req, res) => {
    const status = req.query.status;
    if (status && !['PENDING', 'APPROVED', 'REJECTED'].includes(status))
      fail(400, 'Invalid request status');
    const page = Math.max(1, Math.min(10000, Math.trunc(Number(req.query.page) || 1)));
    const limit = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit) || 25)));
    const filter = status ? { status } : {};
    const [requests, total, pendingCount] = await Promise.all([
      ProRequest.find(filter)
        .populate('userId', 'firstName lastName email subscription.expiresAt')
        .populate('moderatedBy', 'firstName lastName email')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ProRequest.countDocuments(filter),
      ProRequest.countDocuments({ status: 'PENDING' }),
    ]);
    res.json({ requests, total, pendingCount, page, pages: Math.ceil(total / limit) });
  }),
);

router.put(
  '/requests/:requestId/decision',
  route(async (req, res) => {
    const requestId = id(req.params.requestId);
    const status = req.body?.status;
    if (!['APPROVED', 'REJECTED'].includes(status))
      fail(400, 'Choose APPROVED or REJECTED');

    await Promise.all([ProRequest.init(), Event.init(), Notification.init()]);
    const session = await mongoose.startSession();
    let decided;
    try {
      await session.withTransaction(async () => {
        const now = new Date();
        decided = await ProRequest.findOneAndUpdate(
          { _id: requestId, status: 'PENDING' },
          {
            $set: {
              status,
              moderatedBy: req.user._id,
              moderatedAt: now,
              rejectedAt: status === 'REJECTED' ? now : null,
            },
          },
          { new: true, runValidators: true, session },
        );
        if (!decided) fail(409, 'This request was already handled or no longer exists.');

        let approvedExpiresAt = null;
        if (status === 'APPROVED') {
          const user = await User.findById(decided.userId).session(session);
          if (!user) fail(404, 'The requesting user no longer exists.');
          const alreadyActive = subscribed(user);
          const expiresAt = alreadyActive
            ? user.subscription.expiresAt
            : new Date(now.getTime() + 30 * 86400000);
          approvedExpiresAt = expiresAt;
          if (!alreadyActive) {
            await User.updateOne(
              { _id: user._id },
              {
                $set: {
                  'subscription.expiresAt': expiresAt,
                  'subscription.grantedBy': req.user._id,
                },
              },
              { session },
            );
          }
          await Event.create(
            [{ userId: decided.userId, adminId: req.user._id, action: 'grant', expiresAt }],
            { session },
          );
        }

        await notify(
          {
            key: `pro-request:${decided._id}:${status.toLowerCase()}`,
            userId: decided.userId,
            type: 'subscription',
            title: status === 'APPROVED' ? 'Your Pro request was approved' : 'Your Pro request was rejected',
            message:
              status === 'APPROVED'
                ? `Pro learning resources are active until ${new Date(approvedExpiresAt).toISOString().slice(0, 10)}.`
                : 'You can submit another request after the 72-hour cooldown.',
            href: '/subscription',
          },
          { session },
        );
      });
    } catch (error) {
      throw mapTransactionError(error);
    } finally {
      await session.endSession();
    }
    res.json({ request: decided });
  }),
);

router.get(
  '/users',
  route(async (req, res) => {
    const search = String(req.query.search || '')
      .trim()
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = await User.find({
      role: 'user',
      ...(search
        ? {
            $or: [
              { firstName: { $regex: search, $options: 'i' } },
              { email: { $regex: search, $options: 'i' } },
            ],
          }
        : {}),
    })
      .select('firstName lastName email subscription.expiresAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(users.map((user) => ({ ...user, active: subscribed(user) })));
  }),
);

router.put(
  '/users/:userId',
  route(async (req, res) => {
    const user = await User.findById(id(req.params.userId));
    if (!user) fail(404, 'User not found');
    const revoke = req.body?.revoke === true;
    const expiresAt = revoke ? null : new Date(req.body?.expiresAt);
    if (
      !revoke &&
      (!Number.isFinite(+expiresAt) ||
        expiresAt <= new Date() ||
        expiresAt > new Date(Date.now() + 2 * 366 * 86400000))
    )
      fail(400, 'Choose an expiry in the future, within two years');
    await Promise.all([Event.init(), Notification.init()]);
    const session = await mongoose.startSession();
    let event;
    try {
      await session.withTransaction(async () => {
        await User.updateOne(
          { _id: user._id },
          {
            $set: {
              'subscription.expiresAt': expiresAt,
              'subscription.grantedBy': req.user._id,
            },
          },
          { session },
        );
        [event] = await Event.create(
          [{ userId: user._id, adminId: req.user._id, action: revoke ? 'revoke' : 'grant', expiresAt }],
          { session },
        );
        await notify(
          {
            key: `subscription:${event._id}`,
            userId: user._id,
            type: 'subscription',
            title: revoke ? 'Pro access ended' : 'Your Pro access is active',
            message: revoke
              ? 'Your account is now on the free plan.'
              : `Solutions and videos are available until ${expiresAt.toISOString().slice(0, 10)}.`,
            href: '/subscription',
          },
          { session },
        );
      });
    } catch (error) {
      throw mapTransactionError(error);
    } finally {
      await session.endSession();
    }
    res.json({ active: !revoke && subscribed({ subscription: { expiresAt } }), expiresAt });
  }),
);

module.exports = router;
