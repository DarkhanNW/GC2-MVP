# Presentation Q&A prep

Use the v2 brief: 15 minutes for the presentation, then 5 minutes for Q&A. Every member should answer at least one question. Keep answers short: state the rule, point to its source, then name the check or limitation. Do not claim a live test or rehearsal that has not happened.

## Team question owners

| Question | Lead | Backup |
| --- | --- | --- |
| What decides whether a sourcing request is accepted? | M3 — Rynne Barrios | M2 — Bryan Kier Leopando |
| What fills a pool, and what if requests arrive together? | M3 — Rynne Barrios | M2 — Bryan Kier Leopando |
| Why does a declined request return 201? | M3 — Rynne Barrios | M1 — Kevin Michael Lee |
| Where is the order total computed? | M3 — Rynne Barrios | M5 — Ali Custodio |
| How is the last unit protected? | M3 — Rynne Barrios | M2 — Bryan Kier Leopando |
| What prevents a double-click from placing two orders? | M5 — Ali Custodio | M3 — Rynne Barrios |
| Why are the pool target and prices those numbers? | M1 — Kevin Michael Lee | M3 — Rynne Barrios |
| Why use 100-Yard instead of Shopee? | M1 — Kevin Michael Lee | M4 — Justin Ivan Lim |
| What if the database is down or the server is asleep? | M2 — Bryan Kier Leopando | M5 — Ali Custodio |
| Which GC2 feedback did we adopt, and why? | M1 — Kevin Michael Lee | All |
| Which parts did AI write, and what did we change? | Each member, for their own work | — |

## Questions and evidence

### 1. Which line decides whether a sourcing request is accepted?

`quoteRequest()` compares the customer's `maxPrice` with the server's `QUOTED_PRICE[category]`. At or above the quote it returns `pooling`; below it returns `declined` and a counter-offer. The route saves that result; the browser cannot choose the stored status.

**Point to:** [`quoteRequest()`](../server/services/sourcing.js#L22), especially the comparison `if (maxPrice >= quotedPrice)` at [line 29](../server/services/sourcing.js#L29); the route calls it at [line 174](../server/routes/sourcingRequests.js#L174).

### 2. Which line decides that a pool is full, and what if two requests arrive at once?

`joinPool()` sums the quantities of requests still `pooling` for the same team/category key. At `joined >= POOL_TARGET`—six—it changes all those requests to `ordered` in the same transaction. Before counting, it increments a shared pool-lock document inside that transaction, so concurrent joins contend on the same lock; the count and fill update are transactional too.

**Point to:** [`joinPool()`](../server/services/sourcing.js#L56): the lock update at [lines 60–64](../server/services/sourcing.js#L60), count at [line 69](../server/services/sourcing.js#L69), threshold `pool.joined < POOL_TARGET` at [line 74](../server/services/sourcing.js#L74), and fill update at [lines 77–87](../server/services/sourcing.js#L77). The route saves the request and joins the pool in one transaction at [lines 172–200](../server/routes/sourcingRequests.js#L172).

**Be precise:** the regression tests stub model calls; we have not run a live replica-set concurrency test. Explain the transaction/lock design without claiming that a production race test has passed.

### 3. Why does a declined request return 201 instead of 400?

The request is valid and a new record is saved. `declined` is the sourcing decision, not a malformed request. `201 Created` confirms the record exists and includes the counter-offer; `400` is for invalid input.

**Point to:** save and response in [`POST /api/sourcing-requests`](../server/routes/sourcingRequests.js#L190), [201 response at line 200](../server/routes/sourcingRequests.js#L200), and the decision in [`quoteRequest()`](../server/services/sourcing.js#L29).

### 4. Where is the order total computed, and what if the browser sends a different one?

The browser's total is only a preview. The server builds order items using current database product prices, calls `calculateTotals()` with those items and the selected region, and saves the returned totals. It does not accept a browser-supplied total.

**Point to:** server prices in [`POST /api/orders`](../server/routes/orders.js#L217), total calculation at [line 222](../server/routes/orders.js#L222), and [`calculateTotals()`](../server/services/totals.js#L3).

### 5. How do you stop two buyers taking the last unit?

Inside the order transaction, the stock update only matches the selected size if `stock >= qty`, then decrements it atomically. If the conditional update matches no product, the server aborts the transaction and returns `409`; it does not save an order with insufficient stock.

**Point to:** the conditional update and decrement in [`POST /api/orders`](../server/routes/orders.js#L188), with the insufficient-stock error at [line 204](../server/routes/orders.js#L204).

### 6. What stops a double-click from creating two orders?

Checkout sets a `submitting` guard, ignores another submit while it is true, disables the button, and only re-enables it after a failed request.

**Important limitation:** this is client-side duplicate-submit protection, not server idempotency. A manually replayed request or a second browser can still submit again; the server's stock transaction prevents overselling, but does not deduplicate identical orders.

**Point to:** [`checkout.js`](../public/js/checkout.js#L285) for the submit guard and [lines 317–325](../public/js/checkout.js#L317) for disabling and sending the request.

### 7. Why is the pool target six, and why are the prices set that way?

The group estimates ₱760 of fixed handling per special order and allocates about ₱150 per item to cover it: ₱760 / ₱150 = 5.07, rounded up to six. At the target, estimated overseas shipping per item falls from ₱3,300 to ₱51 for jerseys, ₱4,200 to ₱141 for hoodies, and ₱3,300 to ₱34 for tees. The quoted prices are the featured catalog price plus a ₱300 convenience fee. These are group estimates, not measured supplier invoices.

**Point to:** `POOL_TARGET` and the category constants in [`sourcing.js`](../server/services/sourcing.js#L5), and the assumptions and arithmetic in [business.md, section 4.6](business.md).

### 8. Why would a fan use us instead of Shopee?

We focus on NFL gear a fan cannot readily find locally: local ordering, Philippine payment/delivery, and a sourcing request with a visible pool count. Pooling and off-season purchasing can make a special order cheaper than importing one item alone. We do not claim to beat every Shopee listing; the comparison in our business case is against buying directly from overseas.

**Point to:** the customer comparison and its caveat in [business.md, section 4.6](business.md).

### 9. What happens if the database is down or the server is asleep?

There is no offline order queue. The app must not show a saved order until the API returns its saved order ID. Network/API failures are shown as errors; shipping-region loading can be retried. The health endpoint reports the database state, so an HTTP 200 alone is not proof that the database is connected. A sleeping host may delay the first request; wait for a confirmed response or use the agreed demo fallback.

**Point to:** database connection before the server listens in [`server/index.js`](../server/index.js#L53) (it exits instead of starting without a database), health response at [line 14](../server/index.js#L14), and network/API error mapping in [`api.js`](../public/js/api.js#L60).

## Feedback choice

The feedback adopted—the brief's “comment #4,” recorded in the #104 discussion—was to show the cost of ordering alone beside the pooled shipping cost. It had the highest impact because it changed the upgrade from an invisible backend rule into a customer-facing reason to wait, and shaped the `poolShipping()` values and the status view. We postponed the suggested pool deadline because it needs expiry/cancellation rules, and postponed MOQ price tiers because they conflict with a fixed quote.

Rank it above the #62 test-location/dependency review and the #84 redundant low-stock fallback review: those were useful engineering cleanups, but #104 changed the customer proposition and what the feature communicates.

**Point to:** [`poolShipping()`](../server/services/sourcing.js#L36), the computed pool response in [`sourcingRequests.js`](../server/routes/sourcingRequests.js#L49), and the adopted decision in [business.md, section 4.6](business.md).

## AI-use answer

Every member should answer for their own work, not the team's work in general:

1. Name one concrete AI suggestion from your own PR or `AI-USAGE.md` row.
2. Say what you kept and what you changed or rejected, and why.
3. Point to the resulting code or document and the test/review that checked it.

**M3 (Rynne), from my own `AI-USAGE.md` rows:**

- **#99 sourcing requests API (PR #148), Copilot:** it helped implement the POST/GET/status routes, validation, ceiling-price quotes and pool filling. I followed the merged sourcing contract, reused the order contact validation, and added the sourcing model, team list, Postman requests and focused tests. Checked with `npm test` (6 tests) and `git diff --check`; the live MongoDB/Postman flow was not run, so I don't claim it.
- **#127 `joinPool()` tests, Copilot:** regression tests for declined requests, below-target pools and filling at the target. Model calls are stubbed, so they don't prove live concurrency.
- **#28 POST /api/orders (PR #70), ChatGPT:** guidance on the Order model, validation and the one-transaction save. Tested 201, 400, 404 and 409, and that stock is unchanged after a failed order.

Do not say AI made the business decision. The group chose the feature, prices, target and trade-offs; the log records where AI assisted and how the work was checked.

## Questions for the other groups

For each other group, note one specific thing seen in its demo, then ask a question that probes its evidence or failure handling. Personalize these prompts after watching; do not ask about a feature they did not show.

- **Group 1:** “Your demo showed **[specific result]**. What test or real measurement convinced you this was the right improvement, and what would make you change it?”
- **Group 2:** “When **[specific failure or edge case]** happens, what state is saved, and how does the user know whether the action succeeded?”
- **Group 3:** “Which number or threshold drives **[specific decision]**, and how did you validate that number?”

## Practice checklist

- [ ] Each member answers their assigned question without notes and points to the source.
- [ ] Each member can explain their own AI-assisted change and verification.
- [ ] Personalize and rehearse one substantive question for each other group.
- [ ] Practise once with questions asked at random.
