# 100-Yard Apparel — "Built for the Bowl"

An online store that sources NFL jerseys, hoodies and game-day tops from overseas sellers and sells them locally to Filipino fans, so they don't have to import them themselves. **Try it here: https://one00-yard-apparel.onrender.com** (no setup needed; to run it on your own machine, see [Run it locally](#run-it-locally)).

A visitor can browse the catalog, pick a size and quantity, check out with a simulated payment, and get an order saved in our database. For jerseys, hoodies and tees we don't stock, they can send a **special-sourcing request**: the server prices it against their ceiling and pools it with other fans' requests for the same team, so a group of fans shares one overseas shipment.

- **GC1 proposal:** Group 1, "100 Yard-Apparel"
- **Builds:** GC2 tagged `gc2-v1.0`; Final Project tagged `final-v1.0`

## Special-sourcing requests (our upgrade)

A Facebook or Shopee seller answering chats one by one can't price-check every request or pool demand across customers. Our server does both:

1. **Ceiling-price matching.** The customer picks a team, category, size and quantity (1–3) and enters the most they'll pay (`maxPrice`). `quoteRequest()` in `server/services/sourcing.js` sets the price from our category table (jersey ₱3,500, hoodie ₱3,100, tee ₱1,550, pooled shipping included). If `maxPrice` is below it, the request is saved as `declined` with a counter-offer ("Lowest we can do is ₱X").
2. **Demand pooling.** Accepted requests wait as `pooling` under a pool key of team + category. When their total quantity reaches the pool target (6), `joinPool()` marks every request in the pool `ordered` in one transaction.
3. **Status page.** After submitting, the customer lands on `request-status.html?id=…`, which shows the status, "your max vs you pay", how many of the 6 spots are filled, and solo vs pooled shipping. Local delivery is the full regional fee, paid at handover (free delivery over ₱5,000 applies to catalog orders only).

Routes: `GET /api/teams`, `POST /api/sourcing-requests`, `GET /api/sourcing-requests`, `GET /api/sourcing-requests/:id`, `PATCH /api/sourcing-requests/:id`. Full contract in [docs/routes.md](docs/routes.md) and [docs/schema.md](docs/schema.md); business numbers in [docs/business.md](docs/business.md) section 4.6.

## Uptime monitor
Render's free tier sleeps after ~15 min idle (~22 s cold start). To keep it awake,
an UptimeRobot monitor requests `GET /api/health` every 10 minutes (first load is now ~0.2 s instead of ~22 s).
- Monitor: UptimeRobot → "100-Yard Apparel – health"
- Login: @DarkhanNW, M1
- Alerts: email to M1 if the health check fails
- Demo day: still open the site a few minutes before presenting, in case the monitor misses.

## Roster and ownership

| Member | GitHub | Lane | Owns |
| --- | --- | --- | --- |
| M1 Kevin Michael Lee (Captain) | @DarkhanNW | Captain / DevOps | Repo, server skeleton, deploy, uptime monitor, merging, submission; `GET /api/products/:id`, `GET /api/shipping-tiers`, tiered shipping in `calculateTotals`; API contract (routes.md, schema.md) |
| M2 Bryan Kier Leopando | @bryan-kier | Catalog API | `GET /api/products`, seed script, search/filter/sort, product photos; sourcing price table and `quoteRequest()` |
| M3 Rynne Barrios | @rynnoceros-12 | Orders API | `POST /api/orders`, `GET /api/orders/:id`, stock transaction; sourcing routes, `GET /api/teams`, `joinPool()` |
| M4 Justin Ivan Lim | @justinivanlim | Browse UI | Home, List, Detail screens; sourcing request status page |
| M5 Ali Custodio | @alicstodio | Checkout UI | Cart, Checkout, Confirmation screens; sourcing request form |
| M6 Martin Jed Tan | @martintanaswork-glitch | Owner dashboard | Owner screen, `GET /api/orders`, `GET /api/metrics` |

## Tech stack

| Layer | Tool (version) | Why we chose it |
| --- | --- | --- |
| Runtime | Node.js 20 LTS or newer | Same language on the server and in the browser; matches the class demos. |
| Server | Express 4 | Small and well documented; the routing style the class uses. Our GC1 plan was MERN, so Express was already part of it. |
| Database | MongoDB Atlas (free M0 cluster) + Mongoose 8 | GC1 chose MongoDB because product variants (team, size, stock) fit naturally as documents. Atlas runs as a replica set, so we can use transactions to reduce stock in the same operation that saves the order. |
| Front end | Plain HTML, CSS and JavaScript with `fetch` (ES modules) | No build step, so Express serves the files as they are and every teammate can read every screen. GC1 planned React; we kept plain JavaScript and spent the time on the server-side sourcing feature instead. |
| Hosting | Render (one web service) | Express serves both the API and the `public/` folder from one URL, so there are no cross-origin issues. Free tier is enough for class. |
| API testing | Postman | Required by the brief; import the [exported collection](docs/postman_collection.json) from `docs/`. |
| Automated tests | `node:test` (unit), Playwright (front end) | `npm run test:unit` checks the sourcing price and shipping rules; Playwright tests in `tests/` run the screens against a stubbed API (see [tests/README.md](tests/README.md)). |
| Uptime | UptimeRobot | Pings `/api/health` so the free Render service doesn't cold-start during a demo. |

## Run it locally

1. Install Node.js 20 or newer.
2. Clone the repo and install packages:
   ```bash
   git clone https://github.com/DarkhanNW/GC2-MVP.git
   cd GC2-MVP
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in the values (ask the Captain for the Atlas connection string; never commit it).
4. Load the sample data: `npm run seed`. It **deletes and rebuilds** products, shipping tiers, orders (two sample orders), sourcing requests (an Eagles jerseys pool at 4 of 6, one declined request, one full pool) and sourcing pool locks from `server/seed.js`. It wipes whatever database `MONGODB_URI` points at, so check with the Captain before running it on the shared Atlas database.
5. Start the server: `npm run dev` (restarts on save) or `npm start`
6. Open http://localhost:3000. Check the server is up at http://localhost:3000/api/health.

## Environment variables

| Name | What it is |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string. Ours has no database name after the host, so the data lives in Atlas's default database `test` (Render's `MONGODB_URI` points at the same one). If you add a name, the app will use an empty database until you run `npm run seed`. |
| `PORT` | Port the server listens on (Render sets this for you; locally 3000) |

## Project layout

```
server/
  index.js          Express app: JSON, static files, routes, error handler
  db.js             Mongo connection
  models/           Mongoose schemas (products, orders, shippingTiers, sourcingRequests, pool lock)
  routes/           One file per resource (incl. sourcingRequests.js, teams.js)
  services/         Business rules: totals.js (calculateTotals), sourcing.js (quoteRequest, joinPool)
  validation/       Shared input checks (customer contact fields)
  nflTeams.js       The 32 team slugs and names
  seed.js           Rebuilds the sample data
public/             The front end: one HTML file per screen (incl. request.html, request-status.html), js/, css/, img/
tests/              Unit tests (tests/unit) and Playwright front-end tests
docs/               Route table, schema, business case, challenges, baseline, system diagram, Postman export
```

## Changes since GC1

| GC1 plan | What we built | Why |
| --- | --- | --- |
| React front end | Plain HTML/CSS/JS | No build step; time went to the sourcing feature instead. |
| Accounts with email/password, JWT, admin roles | No login; owner screen is open | Login is out of scope for the class build (GC2 brief 2.8). |
| GCash or PayPal sandbox payment | Simulated payment choice (GCash, Maya, COD) | Real payments are out of GC2 scope. |
| EasyParcel shipping quotes | Our own shipping tiers by region, stored in the database | Third-party APIs are out of GC2 scope; tiers keep "transparent shipping costs" from GC1. |
| Sourcing on request | Special-sourcing requests with ceiling-price matching and demand pooling | Our Final Project upgrade; it is what a seller with a spreadsheet can't do (see above). |
| Email confirmation (Resend/Twilio), restock alerts, order tracking | Not built; sourcing customers check their status page by id instead | Out of scope for the class build. |
| Pre-order system | Pre-order items are labelled but sold like stocked items | A full pre-order flow is out of scope. |

## How we work

See [CONTRIBUTING.md](CONTRIBUTING.md). AI use is logged in [AI-USAGE.md](AI-USAGE.md).
