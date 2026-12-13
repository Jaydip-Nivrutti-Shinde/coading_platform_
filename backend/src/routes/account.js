const router = require('express').Router();
const { route } = require('../utils/http');
const { activeContest } = require('../utils/accessPolicy');
router.use(require('../middlewares/userMiddleware'));
router.get(
  '/exam',
  route(async (req, res) =>
    res.json({
      contest: await activeContest(req.user),
      serverTime: new Date(),
    }),
  ),
);
module.exports = router;
