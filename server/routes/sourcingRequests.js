const express = require('express');
const mongoose = require('mongoose');

const SourcingRequest = require('../models/SourcingRequest');
const ShippingTier = require('../models/ShippingTier');
const categories = require('../productCategories');
const nflTeams = require('../nflTeams');
const { isValidMobile, isValidEmail } = require('../validation/contact');
const {
  POOL_TARGET,
  quoteRequest,
  poolShipping,
  ensurePoolLock,
  joinPool,
} = require('../services/sourcing');

const router = express.Router();
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const ALLOWED_MOVES = {
  pooling: ['cancelled'],
  ordered: ['ready'],
  ready: ['completed'],
};
const DEFAULT_STATUS_NOTES = {
  pooling: 'Waiting for the pool to fill',
  ordered: 'Pool filled, ordered from our supplier. Wait for shipping',
  ready: "Arrived, we'll contact you",
  completed: 'Request completed',
  cancelled: 'Request cancelled',
};

function createError(message, status, field) {
  const error = new Error(message);
  error.status = status;
  error.field = field;
  return error;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function ensureObjectId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError('Sourcing request not found.', 404, 'id');
  }
}

function serializeRequest(request, joined) {
  const result = request.toObject ? request.toObject() : { ...request };
  if (result.status === 'pooling') {
    Object.assign(result, {
      pool: {
        joined,
        target: POOL_TARGET,
        ...poolShipping(result.category),
      },
    });
  } else {
    delete result.pool;
  }
  return result;
}

async function getPoolJoins(requests, session) {
  const activePoolKeys = [
    ...new Set(
      requests
        .filter(request => request.status === 'pooling')
        .map(request => request.poolKey)
    ),
  ];
  if (activePoolKeys.length === 0) return new Map();

  let aggregation = SourcingRequest.aggregate([
    { $match: { status: 'pooling', poolKey: { $in: activePoolKeys } } },
    { $group: { _id: '$poolKey', joined: { $sum: '$qty' } } },
  ]);
  if (session) aggregation = aggregation.session(session);
  const counts = await aggregation;
  return new Map(counts.map(entry => [entry._id, entry.joined]));
}

router.post('/', async (req, res, next) => {
  let session;

  try {
    const body = req.body || {};
    const customer = body.customer;
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
      throw createError('Customer information is required.', 400, 'customer');
    }

    for (const field of ['name', 'mobile', 'email', 'region']) {
      if (!isNonEmptyString(customer[field])) {
        throw createError(`${field} is required.`, 400, `customer.${field}`);
      }
    }
    if (!isValidMobile(customer.mobile)) {
      throw createError(
        'Mobile number must be an 11-digit Philippine number starting with 09.',
        400,
        'customer.mobile'
      );
    }
    if (!isValidEmail(customer.email)) {
      throw createError(
        'Please provide a valid email address.',
        400,
        'customer.email'
      );
    }

    for (const field of ['team', 'category', 'size']) {
      if (!isNonEmptyString(body[field])) {
        throw createError(`${field} is required.`, 400, field);
      }
    }

    const team = body.team.trim();
    const category = body.category.trim();
    const size = body.size.trim();
    const region = customer.region.trim();
    if (!nflTeams.some(entry => entry.slug === team)) {
      throw createError('Please choose a valid NFL team.', 400, 'team');
    }
    if (!categories.includes(category)) {
      throw createError(
        'Category must be one of jerseys, hoodies, or tees.',
        400,
        'category'
      );
    }
    if (!SIZES.includes(size)) {
      throw createError('Please choose a valid size.', 400, 'size');
    }
    if (!Number.isInteger(body.qty) || body.qty < 1 || body.qty > 3) {
      throw createError(
        'Quantity must be a whole number from 1 to 3.',
        400,
        'qty'
      );
    }
    if (body.details !== undefined && typeof body.details !== 'string') {
      throw createError('Details must be a string.', 400, 'details');
    }
    const details = body.details === undefined ? undefined : body.details.trim();
    if (details && details.length > 500) {
      throw createError('Details must be at most 500 characters.', 400, 'details');
    }
    if (!Number.isInteger(body.maxPrice) || body.maxPrice <= 0) {
      throw createError(
        'Maximum price must be a whole number greater than 0.',
        400,
        'maxPrice'
      );
    }

    const tier = await ShippingTier.findOne({ region, active: true }).lean();
    if (!tier) {
      throw createError(
        'Please select a valid shipping region.',
        400,
        'customer.region'
      );
    }

    await ensurePoolLock({ team, category });
    session = await mongoose.startSession();
    let savedRequest;
    let savedPoolJoined = 0;
    await session.withTransaction(async () => {
      savedPoolJoined = 0;
      const quote = quoteRequest({ team, category, maxPrice: body.maxPrice });
      const requestData = {
        customer: {
          name: customer.name.trim(),
          mobile: customer.mobile.trim(),
          email: customer.email.trim().toLowerCase(),
          region,
        },
        team,
        category,
        size,
        qty: body.qty,
        ...(details === undefined ? {} : { details }),
        maxPrice: body.maxPrice,
        ...quote,
      };
      const [created] = await SourcingRequest.create([requestData], { session });

      await joinPool(created, session);
      savedRequest = await SourcingRequest.findById(created._id).session(session);
      if (savedRequest.status === 'pooling') {
        const poolCounts = await getPoolJoins([savedRequest], session);
        savedPoolJoined = poolCounts.get(savedRequest.poolKey) || 0;
      }
    });

    res.status(201).json(serializeRequest(savedRequest, savedPoolJoined));
  } catch (error) {
    next(error);
  } finally {
    if (session) await session.endSession();
  }
});

router.get('/', async (req, res, next) => {
  try {
    const requests = await SourcingRequest.find().sort({ createdAt: -1 }).lean();
    const poolCounts = await getPoolJoins(requests);
    res.status(200).json(
      requests.map(request =>
        serializeRequest(request, poolCounts.get(request.poolKey) || 0)
      )
    );
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    ensureObjectId(req.params.id);
    const request = await SourcingRequest.findById(req.params.id).lean();
    if (!request) {
      throw createError('Sourcing request not found.', 404, 'id');
    }
    const poolCounts = await getPoolJoins([request]);
    res
      .status(200)
      .json(serializeRequest(request, poolCounts.get(request.poolKey) || 0));
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    ensureObjectId(req.params.id);
    const current = await SourcingRequest.findById(req.params.id);
    if (!current) {
      throw createError('Sourcing request not found.', 404, 'id');
    }

    const { status, statusNote } = req.body || {};
    if (
      typeof status !== 'string' ||
      !['declined', 'pooling', 'ordered', 'ready', 'completed', 'cancelled'].includes(status)
    ) {
      throw createError('Please provide a valid status.', 400, 'status');
    }
    if (!(ALLOWED_MOVES[current.status] || []).includes(status)) {
      throw createError(
        `Cannot move a ${current.status} request to ${status}.`,
        400,
        'status'
      );
    }
    if (statusNote !== undefined && typeof statusNote !== 'string') {
      throw createError('Status note must be a string.', 400, 'statusNote');
    }
    const note = statusNote === undefined ? DEFAULT_STATUS_NOTES[status] : statusNote.trim();
    if (note.length > 500) {
      throw createError(
        'Status note must be at most 500 characters.',
        400,
        'statusNote'
      );
    }

    const updated = await SourcingRequest.findOneAndUpdate(
      { _id: current._id, status: current.status },
      { $set: { status, statusNote: note } },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      const stillExists = await SourcingRequest.exists({ _id: current._id });
      if (!stillExists) {
        throw createError('Sourcing request not found.', 404, 'id');
      }
      throw createError('The request status changed; try again.', 400, 'status');
    }

    const poolCounts = await getPoolJoins([updated]);
    res
      .status(200)
      .json(serializeRequest(updated, poolCounts.get(updated.poolKey) || 0));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
