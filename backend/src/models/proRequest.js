const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
      required: true,
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    moderatedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

schema.index(
  { userId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } },
);
schema.index({ status: 1, createdAt: -1 });
schema.index({ userId: 1, status: 1, rejectedAt: -1 });

module.exports = mongoose.model('ProRequest', schema);
