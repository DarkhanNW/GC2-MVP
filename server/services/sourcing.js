const categories = require('../productCategories');

// Numbers from docs/business.md 4.6 (pesos per item).
const QUOTED_PRICE = { jerseys: 3500, hoodies: 3100, tees: 1550 };
const SHIPPING_SOLO = { jerseys: 3300, hoodies: 4200, tees: 3300 };
const SHIPPING_POOLED = { jerseys: 51, hoodies: 141, tees: 34 };
const POOL_TARGET = 6;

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

// joinPool() goes here: owned by Rynne (#127).

module.exports = { QUOTED_PRICE, SHIPPING_SOLO, SHIPPING_POOLED, POOL_TARGET, quoteRequest, poolShipping };
