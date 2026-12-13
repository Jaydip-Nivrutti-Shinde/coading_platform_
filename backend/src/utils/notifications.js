const Notification = require('../models/notification');
async function notify(event, options = {}) {
  await Notification.init();
  try {
    await Notification.updateOne(
      { key: event.key },
      { $setOnInsert: event },
      { upsert: true, ...options },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}
function feedQuery(user) {
  return {
    $or: [
      { userId: user._id, type: { $ne: 'follow' } },
      {
        userId: null,
        type: { $in: ['contest', 'results'] },
        createdAt: { $gte: user.createdAt },
      },
    ],
  };
}
module.exports = { notify, feedQuery };
