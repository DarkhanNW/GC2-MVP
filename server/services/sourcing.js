const categories = require('../productCategories');
const SourcingRequest = require('../models/SourcingRequest');
const SourcingPoolLock = require('../models/SourcingPoolLock');

// Numbers from docs/business.md 4.6 (pesos per item).
const QUOTED_PRICE = { jerseys: 3500, hoodies: 3100, tees: 1550 };
const SHIPPING_SOLO = { jerseys: 3300, hoodies: 4200, tees: 3300 };
const SHIPPING_POOLED = { jerseys: 51, hoodies: 141, tees: 34 };
const POOL_TARGET = 6;

const ORDERED_NOTE = 'Pool filled, ordered from our supplier. Wait for shipping';

function checkCategory(category) {
    if (!categories.includes(category)) {
        const err = new Error('Please choose jerseys, hoodies or tees.');
        err.status = 400;
        err.field = 'category';
        throw err;
    }
}

function quoteRequest(request) {
    const { team, category, maxPrice } = request;
    checkCategory(category);
    const quotedPrice = QUOTED_PRICE[category];
    const poolKey = `${team}|${category}`;

    // The rule: accept only if the customer's ceiling covers our price.
    if (maxPrice >= quotedPrice) {
        return { quotedPrice, poolKey, status: 'pooling', statusNote: 'Waiting for the pool to fill' };
    }
    const statusNote = `Lowest we can do is ₱${quotedPrice.toLocaleString('en-PH')}`;
    return { quotedPrice, poolKey, status: 'declined', statusNote };
}

function poolShipping(category) {
    checkCategory(category);
    return { shippingSolo: SHIPPING_SOLO[category], shippingPooled: SHIPPING_POOLED[category] };
}

async function ensurePoolLock({ team, category }) {
  const poolKey = `${team}|${category}`;
  try {
    await SourcingPoolLock.updateOne(
      { _id: poolKey },
      { $setOnInsert: { sequence: 0 } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    const lockExists = await SourcingPoolLock.exists({ _id: poolKey });
    if (!lockExists) throw error;
  }
}

async function joinPool(request, session) {
  if (request.status !== 'pooling') return;

  // The shared lock serializes joins for a team/category within transactions.
  const lockUpdate = await SourcingPoolLock.updateOne(
    { _id: request.poolKey },
    { $inc: { sequence: 1 } },
    { session }
  );
  if (lockUpdate.matchedCount !== 1) {
    throw new Error(`Missing sourcing pool lock for ${request.poolKey}.`);
  }

  const [pool] = await SourcingRequest.aggregate([
    { $match: { poolKey: request.poolKey, status: 'pooling' } },
    { $group: { _id: null, joined: { $sum: '$qty' } } },
  ]).session(session);

  if (!pool || pool.joined < POOL_TARGET) return;

  const poolFilledAt = new Date();
  await SourcingRequest.updateMany(
    { poolKey: request.poolKey, status: 'pooling' },
    {
      $set: {
        status: 'ordered',
        statusNote: ORDERED_NOTE,
        poolFilledAt,
      },
    },
    { session }
  );
}

module.exports = { QUOTED_PRICE, SHIPPING_SOLO, SHIPPING_POOLED, POOL_TARGET, quoteRequest, poolShipping, ensurePoolLock, joinPool };