const mongoose = require('mongoose');
const nflTeams = require('../nflTeams');
const categories = require('../productCategories');

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, match: /^09\d{9}$/ },
    email: { type: String, required: true, trim: true, lowercase: true },
    region: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const sourcingRequestSchema = new mongoose.Schema(
  {
    customer: { type: customerSchema, required: true },
    team: {
      type: String,
      enum: nflTeams.map(team => team.slug),
      required: true,
      trim: true,
    },
    category: { type: String, enum: categories, required: true, trim: true },
    size: {
      type: String,
      enum: ['S', 'M', 'L', 'XL', 'XXL'],
      required: true,
      trim: true,
    },
    qty: {
      type: Number,
      min: 1,
      max: 3,
      validate: Number.isInteger,
      required: true,
    },
    details: { type: String, trim: true, maxlength: 500 },
    maxPrice: {
      type: Number,
      min: 1,
      validate: Number.isInteger,
      required: true,
    },
    quotedPrice: { type: Number, min: 1, required: true },
    poolKey: { type: String, required: true },
    status: {
      type: String,
      enum: ['declined', 'pooling', 'ordered', 'ready', 'completed', 'cancelled'],
      required: true,
    },
    statusNote: { type: String, trim: true, maxlength: 500 },
    poolFilledAt: Date,
  },
  { timestamps: true, collection: 'sourcingRequests' }
);

module.exports =
  mongoose.models.SourcingRequest ||
  mongoose.model('SourcingRequest', sourcingRequestSchema);
