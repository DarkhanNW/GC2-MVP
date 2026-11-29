# GC2 presentation runbook

**Presentation:** 15 minutes, hard stop at 15:00 from the first word; then 5 minutes of Q&A in SOM 205. Use the updated v2 brief where the earlier 10 + 5 and 15 + 5 timings conflict. Every member speaks.

The deck is [presentation-slides.pdf](./presentation-slides.pdf); its editable source is [presentation-slides.html](./presentation-slides.html). The reflection tab is [gc2-reflection.pdf](./gc2-reflection.pdf).

## Speaking order and clock

| Clock | Speaker | Segment and action |
| --- | --- | --- |
| 00:00–01:15 | M1 — Kevin Michael Lee | Business problem, target customer, value proposition and revenue. |
| 01:15–02:30 | M2 — Bryan Kier Leopando | Three-box system overview and stack. |
| 02:30–04:00 | M4 — Justin Ivan Lim | Browse, product detail, size stock and add to cart. |
| 04:00–05:30 | M5 — Ali Custodio | Checkout, simulated payment and saved confirmation. |
| 05:30–06:30 | M6 — Martin Jed Tan | Owner view: match the new order and verify the size stock decrement. |
| 06:30–07:30 | M3 — Rynne Barrios | Refuse an invalid checkout form; explain that this UI check stops before POST. |
| 07:30–10:30 | M3 + M6 | Run the three sourcing requests; show declined, 5 of 6 joined, and filled/ordered. State the numeric decision. |
| 10:30–12:30 | M2 + M3 | Trace one save and point to `quoteRequest()` / `joinPool()` in the sourcing service. |
| 12:30–13:15 | M4 — Justin Ivan Lim | Improvements since the MVP. |
| 13:15–14:00 | M5 — Ali Custodio | What to build next. |
| 14:00–14:30 | M1 — Kevin Michael Lee | One-sentence close; repeat the six-unit decision. |
| 14:30–15:00 | All | Buffer; stop speaking at 15:00. |

### Suggested opening

> Filipino NFL fans often have to import specialist gear on their own. 100-Yard brings local prices, size-level stock and Philippine delivery together, and lets customers request products we do not stock. We earn through product markup and a ₱300 special-sourcing fee, with local delivery shown transparently.

### Live proofs

**Proof 1 — one complete order, no edits (M4 → M5)**

1. Start on Browse, find an in-stock item, open Detail, choose a size and add it to cart.
2. Checkout with the agreed demo customer record, a valid region and simulated payment. Do not enter real personal or payment details.
3. Submit once. Show the confirmation and its saved order number / server-calculated total.
4. Do not reload or alter the response to manufacture a success.

The deck's example is one Tailgate Graphic Tee (₱1,250) plus Metro Manila delivery (₱100), total ₱1,350. Use it only if the product and tier values on the rehearsed environment match.

**Proof 2 — persisted owner evidence (M6)**

1. Switch to the already-open owner screen or approved database view.
2. Match the new order number to the confirmation.
3. Verify that the ordered product size is down by one. Show the existing owner metrics if time allows.

**Proof 4 — invalid form refused on screen (M3)**

1. Put one available item in the cart, open Checkout and enter `0912345` as the mobile.
2. Submit once. Show `Enter an 11-digit PH mobile number.` beside the mobile field.
3. Verify no new order row and no stock decrement. This is the client-side validation path: it stops before an API request, so describe it as a form refusal, not as a server 400.
4. Remove the test cart item before opening the sourcing request flow.

**USP proof 3 — price ceiling, then demand pool (M3 → M6)**

Use the Eagles jerseys pool, with the demo state prepared at **4 of 6**. Each submitted request has quantity 1.

1. Request a quote with `maxPrice: 3000`. The jersey quote is ₱3,500. Show the saved `declined` status and counter-offer; it does not join the pool.
2. Submit `maxPrice: 4000`. Show the accepted request and **“5 of 6 joined.”**
3. Submit one more request with `maxPrice: 4000`. Show the pool filled at 6 and the accepted members' stored status changing to `ordered`.

The database view should show the saved outcomes; the request/status UI should show the counter-offer and joined count. Do not claim a request is saved until its response or record is visible.

**Decision to say out loud**

> We keep `POOL_TARGET = 6`: estimated overseas freight per item falls from ₱3,300 / ₱4,200 / ₱3,300 solo to ₱51 / ₱141 / ₱34 pooled for jerseys, hoodies and tees. The free-shipping threshold also stays at ₱5,000: our weakest qualifying basket earns ₱1,228, leaving ₱1,048 after the maximum ₱180 local delivery.

## Rehearsal and setup

The sourcing route, service functions, request form/status UI and seeded 4-of-6 pool must all be integrated, deployed to the isolated demo environment and verified before the live rehearsal. Check the actual default branch and deployed build; the talk track is not proof that an open PR has been merged.

- [ ] Open the running app five minutes before the presentation; confirm it responds and the uptime monitor is running.
- [ ] Prepare tabs in this order: running app → owner screen / approved database view → editor at `server/services/sourcing.js` → reflection PDF.
- [ ] Open the slide deck for projection. Do not add extra demo tabs or edit code during the run.
- [ ] Verify the demo database, seeded product stock, test customer, and Eagles pool at 4 of 6. Never run `npm run seed` against shared Atlas without M1's explicit confirmation; the seed command resets data.
- [ ] Make sure the final data cleanup / stock restoration plan is assigned after rehearsal and after the defense.
- [ ] Record the backup only after the live flow is final. Attempt the live demo first; if a recording is used, say so. The brief says a demo that leans on a recording is scored two bands down.

### Full-run rehearsal checklist

Do all four proofs, in order, on the presenting laptop, without touching code between runs. Record actual duration and issues; these boxes are intentionally unchecked until a run has happened.

| Run | Date / laptop | Duration (must be ≤15:00) | Proofs 1, 2, 4, 3 complete | Issues and fix owner |
| --- | --- | --- | --- | --- |
| 1 | — | — | [ ] | — |
| 2 | — | — | [ ] | — |
| 3 | — | — | [ ] | — |

## Q&A and close

- Every member should be able to identify the line/function that determines the sourcing outcome and explain which parts AI helped draft and what the team changed.
- M2/M3 should be ready to trace validation → transaction → quote ceiling → pool join → persisted status.
- M6 should explain what the owner metrics show and how the team would act on them.
- Rank the other three groups in the peer ballot. Watch their demo, business case and explanation; peer scoring is 10%.
- Keep the service, database and uptime monitoring available as required by the final-project brief. After the demo, clean test requests/orders and restore demo stock only with the agreed database procedure.
