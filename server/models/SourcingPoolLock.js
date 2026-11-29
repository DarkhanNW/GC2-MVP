const mongoose = require('mongoose');

const sourcingPoolLockSchema = new mongoose.Schema(
  { _id: String, sequence: { type: Number, default: 0 } },
  { collection: 'sourcingPoolLocks', versionKey: false }
);

module.exports =
  mongoose.models.SourcingPoolLock ||
  mongoose.model('SourcingPoolLock', sourcingPoolLockSchema);
