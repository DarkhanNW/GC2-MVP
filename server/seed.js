/*
 * npm run seed: puts the database in the demo-ready state for Dec 2 (#128).
 * Fallback ladder step 3 (#125): `npm run seed`, `npm start`, reload, and the demo works.
 *
 * It DELETES and re-inserts four collections in the MONGODB_URI database:
 *   - products (10) and shippingTiers (4, free shipping from ₱5,000)
 *   - orders: the 2 test orders from docs/business.md 4.5 (₱4,680 revenue, ₱2,340 average,
 *     top seller Sunday Showdown Home Jersey). Decision (Nov 28, M2): keep sample orders
 *     instead of clearing them, so the owner screen opens with the numbers our slides quote
 *     and the live order in proof 2 shows up as a new row.
 *   - sourcingRequests: written to the fields in docs/schema.md:
 *       Eagles jerseys pool at 4 of 6 (demo proof 3: one request makes it 5 of 6, the next fills it)
 *       one declined request (ceiling below our price, with the counter-offer)
 *       one full Chiefs tees pool, already `ordered`
 *   - sourcingPoolLocks (from #148): cleared only. The route recreates a pool's lock on the
 *     next request (`ensurePoolLock`), so there is nothing to insert.
 *
 * Product stock below is the stock AFTER the two sample orders.
 *
 * WARNING: anything created since the last seed is lost (orders placed in rehearsals,
 * teammates' test orders, sourcing requests). It runs only when someone types
 * `npm run seed`; merging or deploying never runs it. Run it on your own database for
 * rehearsals; on the shared Atlas database only after agreeing with M1.
 *
 * Prices, POOL_TARGET and the accept/decline rule come from server/services/sourcing.js,
 * so the sample requests always match what the API would decide.
 */
require('dotenv').config();
const { connectDB, mongoose } = require('./db');
const Product = require('./models/Product');
const ShippingTier = require('./models/ShippingTier');
const Order = require('./models/Order');
const { POOL_TARGET, quoteRequest } = require('./services/sourcing');

const products = [
  {
    name: 'Sunday Showdown Home Jersey',
    slug: 'sunday-showdown-home-jersey',
    image: 'img/products/sunday-showdown-home-jersey.webp',
    category: 'jerseys',
    team: 'Pittsburgh Steelers',
    price: 3200,
    description: 'A black-and-gold home jersey for Steelers game day.',
    featured: true,
    sizes: [
      { size: 'S', stock: 5 },
      { size: 'M', stock: 2 },
      { size: 'L', stock: 8 },
      { size: 'XL', stock: 4 },
      { size: 'XXL', stock: 2 },
    ],
  },
  {
    name: 'Primetime Away Jersey',
    slug: 'primetime-away-jersey',
    image: 'img/products/primetime-away-jersey.webp',
    category: 'jerseys',
    team: 'San Francisco 49ers',
    price: 3300,
    description: 'A red-and-white away jersey for the Faithful.',
    sizes: [
      { size: 'S', stock: 4 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
      { size: 'XXL', stock: 1 },
    ],
  },
  {
    name: 'Midnight Alternate Jersey',
    slug: 'midnight-alternate-jersey',
    image: 'img/products/midnight-alternate-jersey.webp',
    category: 'jerseys',
    team: 'Philadelphia Eagles',
    price: 3400,
    description: 'An Eagles alternate jersey in midnight green.',
    sizes: [
      { size: 'S', stock: 3 },
      { size: 'M', stock: 0 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 4 },
      { size: 'XXL', stock: 2 },
    ],
  },
  {
    name: 'Retro Game Day Jersey',
    slug: 'retro-game-day-jersey',
    image: 'img/products/retro-game-day-jersey.webp',
    category: 'jerseys',
    team: 'Las Vegas Raiders',
    price: 3100,
    description: 'A classic silver-and-black jersey for Raiders fans.',
    sizes: [
      { size: 'S', stock: 2 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 3 },
      { size: 'XXL', stock: 1 },
    ],
  },
  {
    name: 'Endzone Pullover Hoodie',
    slug: 'endzone-pullover-hoodie',
    image: 'img/products/endzone-pullover-hoodie.webp',
    category: 'hoodies',
    team: 'Kansas City Chiefs',
    price: 2800,
    description: 'A warm pullover hoodie in Chiefs red.',
    featured: true,
    sizes: [
      { size: 'S', stock: 4 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 2 },
      { size: 'XL', stock: 3 },
      { size: 'XXL', stock: 2 },
    ],
  },
  {
    name: 'Cold Front Fleece Hoodie',
    slug: 'cold-front-fleece-hoodie',
    image: 'img/products/cold-front-fleece-hoodie.webp',
    category: 'hoodies',
    team: 'Buffalo Bills',
    price: 2950,
    description: 'A fleece-lined hoodie for cold-weather football.',
    sizes: [
      { size: 'S', stock: 3 },
      { size: 'M', stock: 0 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 5 },
      { size: 'XXL', stock: 2 },
    ],
  },
  {
    name: 'Sideline Zip Hoodie',
    slug: 'sideline-zip-hoodie',
    image: 'img/products/sideline-zip-hoodie.webp',
    category: 'hoodies',
    team: 'Dallas Cowboys',
    price: 2650,
    description: 'A lightweight zip hoodie in Cowboys navy.',
    sizes: [
      { size: 'S', stock: 4 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 4 },
      { size: 'XXL', stock: 4 },
    ],
  },
  {
    name: 'Tailgate Graphic Tee',
    slug: 'tailgate-graphic-tee',
    image: 'img/products/tailgate-graphic-tee.webp',
    category: 'tees',
    team: 'Green Bay Packers',
    price: 1250,
    description: 'A soft cotton tee for a Packers tailgate.',
    featured: true,
    sizes: [
      { size: 'S', stock: 7 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 4 },
      { size: 'XXL', stock: 3 },
    ],
  },
  {
    name: 'Fourth Quarter Tee',
    slug: 'fourth-quarter-tee',
    image: 'img/products/fourth-quarter-tee.webp',
    category: 'tees',
    team: 'New York Giants',
    price: 1190,
    description: 'A game-day graphic tee in Giants blue.',
    sizes: [
      { size: 'S', stock: 5 },
      { size: 'M', stock: 3 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
      { size: 'XXL', stock: 1 },
    ],
  },
  {
    name: 'Limited Run Championship Tee',
    slug: 'limited-run-championship-tee',
    image: 'img/products/limited-run-championship-tee.webp',
    category: 'tees',
    team: 'New England Patriots',
    price: 1450,
    description: 'A limited-run championship tee, available by pre-order.',
    preOrder: true,
    sizes: [
      { size: 'S', stock: 6 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 5 },
      { size: 'XXL', stock: 4 },
    ],
  },
];

const FREE_SHIPPING_MIN = 5000;

const shippingTiers = [
  { region: 'Metro Manila', fee: 100, freeShippingMin: FREE_SHIPPING_MIN, active: true },
  { region: 'Luzon', fee: 130, freeShippingMin: FREE_SHIPPING_MIN, active: true },
  { region: 'Visayas', fee: 160, freeShippingMin: FREE_SHIPPING_MIN, active: true },
  { region: 'Mindanao', fee: 180, freeShippingMin: FREE_SHIPPING_MIN, active: true },
];

/* ---------- sample orders (docs/business.md 4.5) ---------- */

function feeFor(region) {
  return shippingTiers.find(tier => tier.region === region).fee;
}

// One item per order, priced from the saved product, shipping from the tiers above.
function sampleOrder(saved, { date, slug, size, customer, paymentMethod }) {
  const product = saved.find(p => p.slug === slug);
  const _id = new mongoose.Types.ObjectId();
  const shippingFee = feeFor(customer.region);
  return {
    _id,
    orderNo: `100Y-${date.replace(/-/g, '')}-${_id.toString().toUpperCase()}`,
    customer,
    items: [
      { productId: product._id, name: product.name, size, qty: 1, unitPrice: product.price, lineTotal: product.price },
    ],
    subtotal: product.price,
    shippingFee,
    total: product.price + shippingFee,
    paymentMethod,
    createdAt: new Date(`${date}T10:00:00+08:00`),
  };
}

const orderSpecs = [
  {
    // ₱3,200 + ₱130 Luzon = ₱3,330
    date: '2026-11-10',
    slug: 'sunday-showdown-home-jersey',
    size: 'L',
    paymentMethod: 'gcash',
    customer: {
      name: 'Maria Santos', mobile: '09171234501', email: 'maria.santos@example.com',
      street: '12 Mabini St', city: 'Baguio City', province: 'Benguet', region: 'Luzon',
    },
  },
  {
    // ₱1,250 + ₱100 Metro Manila = ₱1,350 (the Challenge 2 order)
    date: '2026-11-16',
    slug: 'tailgate-graphic-tee',
    size: 'M',
    paymentMethod: 'cod',
    customer: {
      name: 'Juan Dela Cruz', mobile: '09171234567', email: 'juan@example.com',
      street: '45 Katipunan Ave', city: 'Quezon City', province: 'Metro Manila', region: 'Metro Manila',
    },
  },
];

/* ---------- sample sourcing requests (docs/schema.md, sourcingRequests) ---------- */

const ORDERED_NOTE = 'Pool filled, ordered from our supplier. Wait for shipping';

// Each sample request goes through the real rule, quoteRequest(), so the seed can never
// disagree with what POST /api/sourcing-requests would decide.
function sourcingRequest({ minutesAgo, name, mobile, region, team, category, size, qty, maxPrice, details = '' }) {
  const { quotedPrice, poolKey, status, statusNote } = quoteRequest({ team, category, maxPrice });
  const at = new Date(Date.now() - minutesAgo * 60 * 1000);
  return {
    customer: { name, mobile, email: `${name.split(' ')[0].toLowerCase()}@example.com`, region },
    team, category, size, qty, details, maxPrice,
    quotedPrice, poolKey, status, statusNote,
    createdAt: at,
    updatedAt: at,
  };
}

// Mark every request in a full pool as ordered, all with the same poolFilledAt.
function fillPool(requests) {
  const filledAt = requests[requests.length - 1].createdAt;
  return requests.map(r => ({ ...r, status: 'ordered', statusNote: ORDERED_NOTE, poolFilledAt: filledAt, updatedAt: filledAt }));
}

const eaglesPool = [ // qty 2 + 1 + 1 = 4 of 6 (POOL_TARGET - 2)
  { minutesAgo: 300, name: 'Paolo Reyes', mobile: '09181112233', region: 'Metro Manila', team: 'philadelphia-eagles', category: 'jerseys', size: 'L', qty: 2, maxPrice: 4000, details: 'Hurts #1, Kelly green alternate' },
  { minutesAgo: 200, name: 'Bea Lim', mobile: '09192223344', region: 'Visayas', team: 'philadelphia-eagles', category: 'jerseys', size: 'M', qty: 1, maxPrice: 3800 },
  { minutesAgo: 100, name: 'Carlo Mendoza', mobile: '09203334455', region: 'Luzon', team: 'philadelphia-eagles', category: 'jerseys', size: 'XL', qty: 1, maxPrice: 3500 },
].map(sourcingRequest);

const declinedRequest = sourcingRequest(
  { minutesAgo: 150, name: 'Dana Cruz', mobile: '09214445566', region: 'Mindanao', team: 'dallas-cowboys', category: 'hoodies', size: 'M', qty: 1, maxPrice: 2500 }
);

const chiefsPool = fillPool([ // qty 3 + 2 + 1 = 6 of 6: full
  { minutesAgo: 2880, name: 'Enzo Garcia', mobile: '09225556677', region: 'Metro Manila', team: 'kansas-city-chiefs', category: 'tees', size: 'L', qty: 3, maxPrice: 1800 },
  { minutesAgo: 2000, name: 'Faye Torres', mobile: '09236667788', region: 'Luzon', team: 'kansas-city-chiefs', category: 'tees', size: 'S', qty: 2, maxPrice: 1600 },
  { minutesAgo: 1440, name: 'Gio Navarro', mobile: '09247778899', region: 'Visayas', team: 'kansas-city-chiefs', category: 'tees', size: 'M', qty: 1, maxPrice: 1550 },
].map(sourcingRequest));

const sourcingRequests = [...eaglesPool, declinedRequest, ...chiefsPool];

// Guard: if POOL_TARGET changes, the demo pools must change with it.
const joined = pool => pool.reduce((sum, r) => sum + r.qty, 0);
if (joined(eaglesPool) !== POOL_TARGET - 2 || joined(chiefsPool) !== POOL_TARGET) {
  throw new Error('Sample sourcing pools no longer match POOL_TARGET; update them in seed.js.');
}

async function seed() {
  try {
    await connectDB(process.env.MONGODB_URI);
    // No SourcingRequest model yet (#99), so write straight to the collection.
    const requestsCollection = mongoose.connection.collection('sourcingRequests');
    // Pool locks from #148: per-pool counters the route recreates on demand.
    const poolLocksCollection = mongoose.connection.collection('sourcingPoolLocks');

    await Promise.all([
      Product.deleteMany({}),
      ShippingTier.deleteMany({}),
      Order.deleteMany({}),
      requestsCollection.deleteMany({}),
      poolLocksCollection.deleteMany({}),
    ]);

    const saved = await Product.insertMany(products);
    await ShippingTier.insertMany(shippingTiers);
    await Order.insertMany(orderSpecs.map(spec => sampleOrder(saved, spec)));
    await requestsCollection.insertMany(sourcingRequests);

    console.log(
      `Seeded ${products.length} products, ${shippingTiers.length} shipping tiers, ` +
      `${orderSpecs.length} orders and ${sourcingRequests.length} sourcing requests.`
    );
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

seed().catch(error => {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
});
