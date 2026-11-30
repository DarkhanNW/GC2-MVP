// tests/ is an ES module folder (tests/package.json), so this file uses import.
import test from 'node:test';
import assert from 'node:assert';
import { quoteRequest, poolShipping, POOL_TARGET } from '../../server/services/sourcing.js';

const jersey = { team: 'philadelphia-eagles', category: 'jerseys' };

test('jersey with a ₱3,000 ceiling is declined with a counter-offer', () => {
    const result = quoteRequest({ ...jersey, maxPrice: 3000 });
    assert.strictEqual(result.status, 'declined');
    assert.strictEqual(result.statusNote, 'Lowest we can do is ₱3,500');
    assert.strictEqual(result.quotedPrice, 3500);
});

test('jersey with a ₱4,000 ceiling joins the pool and pays our price, not the ceiling', () => {
    const result = quoteRequest({ ...jersey, maxPrice: 4000 });
    assert.strictEqual(result.status, 'pooling');
    assert.strictEqual(result.statusNote, 'Waiting for the pool to fill');
    assert.strictEqual(result.quotedPrice, 3500);
});

test('a ceiling exactly equal to our price is accepted', () => {
    const result = quoteRequest({ ...jersey, maxPrice: 3500 });
    assert.strictEqual(result.status, 'pooling');
});

test('each category has its own price', () => {
    assert.strictEqual(quoteRequest({ team: 'x', category: 'jerseys', maxPrice: 1 }).quotedPrice, 3500);
    assert.strictEqual(quoteRequest({ team: 'x', category: 'hoodies', maxPrice: 1 }).quotedPrice, 3100);
    assert.strictEqual(quoteRequest({ team: 'x', category: 'tees', maxPrice: 1 }).quotedPrice, 1550);
});

test('poolKey is team|category', () => {
    const result = quoteRequest({ ...jersey, maxPrice: 4000 });
    assert.strictEqual(result.poolKey, 'philadelphia-eagles|jerseys');
});

test('poolShipping returns solo and pooled shipping per category', () => {
    assert.deepStrictEqual(poolShipping('jerseys'), { shippingSolo: 3300, shippingPooled: 51 });
    assert.deepStrictEqual(poolShipping('hoodies'), { shippingSolo: 4200, shippingPooled: 141 });
    assert.deepStrictEqual(poolShipping('tees'), { shippingSolo: 3300, shippingPooled: 34 });
});

test('POOL_TARGET is 6', () => {
    assert.strictEqual(POOL_TARGET, 6);
});

test('an unknown category throws a 400 on the category field', () => {
    const expected = { status: 400, field: 'category' };
    assert.throws(() => quoteRequest({ team: 'x', category: 'hats', maxPrice: 4000 }), expected);
    assert.throws(() => poolShipping('hats'), expected);
});
