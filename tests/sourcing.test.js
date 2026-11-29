import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');
const nflTeams = require('../server/nflTeams');
const SourcingRequest = require('../server/models/SourcingRequest');
const SourcingPoolLock = require('../server/models/SourcingPoolLock');
const sourcingRoutes = require('../server/routes/sourcingRequests');
const { isValidEmail, isValidMobile } = require('../server/validation/contact');
const {
  POOL_TARGET,
  joinPool,
  poolShipping,
  quoteRequest,
} = require('../server/services/sourcing');

test('team list contains 32 unique slugs', () => {
  assert.equal(nflTeams.length, 32);
  assert.equal(new Set(nflTeams.map(team => team.slug)).size, 32);
});

test('sourcing quote accepts an adequate ceiling and declines a lower one', () => {
  const accepted = quoteRequest({
    team: 'philadelphia-eagles',
    category: 'jerseys',
    maxPrice: 3500,
  });
  const declined = quoteRequest({
    team: 'philadelphia-eagles',
    category: 'jerseys',
    maxPrice: 3499,
  });

  assert.equal(accepted.status, 'pooling');
  assert.equal(accepted.quotedPrice, 3500);
  assert.equal(accepted.poolKey, 'philadelphia-eagles|jerseys');
  assert.equal(declined.status, 'declined');
  assert.equal(declined.statusNote, 'Lowest we can do is ₱3,500');
});

test('pool shipping and target are available for the response projection', () => {
  assert.equal(POOL_TARGET, 6);
  assert.deepEqual(poolShipping('tees'), {
    shippingSolo: 3300,
    shippingPooled: 34,
  });
});

test('non-pooling requests do not touch the pool', async t => {
  t.mock.method(SourcingPoolLock, 'updateOne', () => {
    throw new Error('A declined request must not lock a pool.');
  });
  t.mock.method(SourcingRequest, 'aggregate', () => {
    throw new Error('A declined request must not count pool members.');
  });

  await joinPool(
    { status: 'declined', poolKey: 'philadelphia-eagles|jerseys' },
    {}
  );
});

test('pool below target stays open and uses the transaction session', async t => {
  const session = {};
  const events = [];
  let updateManyCalls = 0;

  t.mock.method(SourcingPoolLock, 'updateOne', async (filter, update, options) => {
    events.push('lock');
    assert.deepEqual(filter, { _id: 'philadelphia-eagles|jerseys' });
    assert.deepEqual(update, { $inc: { sequence: 1 } });
    assert.equal(options.session, session);
    return { matchedCount: 1 };
  });
  t.mock.method(SourcingRequest, 'aggregate', pipeline => {
    assert.deepEqual(pipeline[0].$match, {
      poolKey: 'philadelphia-eagles|jerseys',
      status: 'pooling',
    });
    assert.deepEqual(pipeline[1].$group.joined, { $sum: '$qty' });
    return {
      session: async actualSession => {
        events.push('count');
        assert.equal(actualSession, session);
        return [{ joined: POOL_TARGET - 1 }];
      },
    };
  });
  t.mock.method(SourcingRequest, 'updateMany', async () => {
    updateManyCalls += 1;
  });

  await joinPool(
    { status: 'pooling', poolKey: 'philadelphia-eagles|jerseys' },
    session
  );

  assert.deepEqual(events, ['lock', 'count']);
  assert.equal(updateManyCalls, 0);
});

test('pool at or above target orders every waiting request in the same transaction', async t => {
  const sessions = [{ id: 'target' }, { id: 'overfilled' }];
  const joinedCounts = [POOL_TARGET, POOL_TARGET + 1];
  const events = [];
  const updateArgs = [];

  t.mock.method(SourcingPoolLock, 'updateOne', async (filter, update, options) => {
    events.push('lock');
    assert.equal(filter._id, 'philadelphia-eagles|jerseys');
    assert.ok(sessions.includes(options.session));
    return { matchedCount: 1 };
  });
  t.mock.method(SourcingRequest, 'aggregate', () => ({
    session: async actualSession => {
      events.push('count');
      assert.ok(sessions.includes(actualSession));
      return [{ joined: joinedCounts.shift() }];
    },
  }));
  t.mock.method(SourcingRequest, 'updateMany', async (...args) => {
    events.push('fill');
    updateArgs.push(args);
  });

  for (const session of sessions) {
    await joinPool(
      { status: 'pooling', poolKey: 'philadelphia-eagles|jerseys' },
      session
    );
  }

  assert.deepEqual(events, [
    'lock', 'count', 'fill',
    'lock', 'count', 'fill',
  ]);
  assert.equal(updateArgs.length, 2);
  for (const [index, [filter, update, options]] of updateArgs.entries()) {
    assert.deepEqual(filter, {
      poolKey: 'philadelphia-eagles|jerseys',
      status: 'pooling',
    });
    assert.equal(update.$set.status, 'ordered');
    assert.equal(
      update.$set.statusNote,
      'Pool filled, ordered from our supplier. Wait for shipping'
    );
    assert.ok(update.$set.poolFilledAt instanceof Date);
    assert.equal(options.session, sessions[index]);
  }
});

test('sourcing shares the order mobile and email validation rules', () => {
  assert.equal(isValidMobile(' 09171234567 '), true);
  assert.equal(isValidMobile('091234'), false);
  assert.equal(isValidEmail(' juan@example.com '), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

test('quote rejects an unsupported category as a field validation error', () => {
  assert.throws(
    () => quoteRequest({ team: 'philadelphia-eagles', category: 'hats', maxPrice: 4000 }),
    error => error.status === 400 && error.field === 'category'
  );
});

test('sourcing route returns field-specific 4xx responses for invalid inputs', async t => {
  const app = express();
  app.use(express.json());
  app.use('/api/sourcing-requests', sourcingRoutes);
  app.use((error, req, res, next) => {
    const body = { error: error.message };
    if (error.field) body.field = error.field;
    res.status(error.status || 500).json(body);
  });

  const server = app.listen(0);
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
  }));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/sourcing-requests`;
  const customer = {
    name: 'Juan Dela Cruz',
    mobile: '09171234567',
    email: 'juan@example.com',
    region: 'Metro Manila',
  };
  const valid = {
    customer,
    team: 'philadelphia-eagles',
    category: 'jerseys',
    size: 'L',
    qty: 1,
    maxPrice: 4000,
  };
  const cases = [
    [{ ...valid, team: undefined }, 'team'],
    [{ ...valid, customer: { ...customer, mobile: '091234' } }, 'customer.mobile'],
    [{ ...valid, category: 'hats' }, 'category'],
    [{ ...valid, qty: -3 }, 'qty'],
  ];

  for (const [body, field] of cases) {
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.field, field);
    assert.deepEqual(Object.keys(payload).sort(), ['error', 'field']);
  }

  const malformedId = await fetch(`${baseUrl}/bad-id`);
  assert.equal(malformedId.status, 404);
  assert.equal((await malformedId.json()).field, 'id');
});
