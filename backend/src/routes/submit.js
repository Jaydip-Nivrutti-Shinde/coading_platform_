
const express = require('express');
const submitRouter = express.Router();
const userMiddleware = require("../middlewares/userMiddleware");
const {submitCode,runCode} = require("../controllers/userSubmission");
const rateLimit = require('../middlewares/rateLimit');
const judgeRateLimit = rateLimit({ name: 'judge', limit: 20, windowSeconds: 60, byUser: true });

submitRouter.post("/submit/:id", userMiddleware, judgeRateLimit, submitCode);
submitRouter.post("/run/:id",userMiddleware, judgeRateLimit, runCode);

module.exports = submitRouter;

