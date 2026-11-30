# AI-assisted sourcing code QA

**Review date:** Nov 30

**Scope:** Static cross-check of the sourcing feature PR branches against `docs/schema.md` and `docs/business.md`.

This is a source review, not the assigned owners' hand-check or a second member's sign-off. The boxes in the final table stay open until those people review their own code. No live end-to-end sourcing flow or replica-set concurrency test was run. Do not treat this report as evidence that the feature is merged or ready on the demo environment.

## Static review results

| Owner / issue | Source reviewed | Static result | Still needed |
| --- | --- | --- | --- |
| M2 Bryan — #117 | [`quoteRequest()` and `poolShipping()` in PR #142](https://github.com/DarkhanNW/GC2-MVP/pull/142) | The rule uses the server price table, accepts when `maxPrice >= quotedPrice`, returns a counter-offer below it, and returns the category-specific solo/pooled shipping values. The listed constants match the sourcing numbers in `docs/business.md` 4.6. | M2's own hand-check and a second member's read. |
| M3 Rynne — #99 and #127 | [`server/routes/sourcingRequests.js`, model, teams and service in PR #148](https://github.com/DarkhanNW/GC2-MVP/pull/148); [pool tests in PR #153](https://github.com/DarkhanNW/GC2-MVP/pull/153) | The route calls `quoteRequest()` and `joinPool()` inside the transaction; `joinPool()` contains the pool threshold and fill update. The API/model use the contract field names, and the 32 team slugs are shared by the route and model. The #127 tests use stubs, not a live replica set. | M3's own hand-check and a second member's read. Resolve the `customer.region` contract discrepancy below. |
| M4 Justin — #118 | [`request-status.html` and `request-status.js` in PR #140](https://github.com/DarkhanNW/GC2-MVP/pull/140) | The page renders `status`, `statusNote`, `quotedPrice`, `maxPrice`, and pool values returned by the API. It formats amounts and draws progress; it does not calculate the quote or pool decision in the browser. | M4's own hand-check and a second member's read. PR #140 is still open and was marked merge-conflicted at review time; integration remains pending. |
| M5 Ali — #100 | [`request.html` and `request.js` in PR #146](https://github.com/DarkhanNW/GC2-MVP/pull/146) | The form sends the contract fields, including the customer's entered `maxPrice`; it does not calculate `quotedPrice` or a total. It redirects using the server-returned request ID. The PR reports mocked-API tests; full backend integration remains pending. | M5's own hand-check and a second member's read. |
| M6 Martin — #102 | Owner sourcing queue | No implementation PR was present in the open PR list at review time. | N/A unless the queue is built before the demo. |

## Contract discrepancy to resolve

The `customer.region` field name is consistent across the form, route, model and status page, but its storage rule is not:

- `docs/schema.md` says `customer.region` is **not stored** on the request.
- The #99 route and `SourcingRequest` model persist `customer.region`.
- The #118 status page reads `req.customer.region` to look up and show the local delivery fee.

This looks intentional for the status page, but it does not match the written contract. Do not silently change the contract in this QA PR: the schema says changes require a `Contract change:` issue. The team should decide whether to keep the value in the saved request and update the contract through that process, or remove persistence and redesign how the status page gets the region. Leave #136 open until the decision is recorded and the affected owners re-check their work.

## Cross-checks

- The API route delegates quote and pool decisions to `server/services/sourcing.js`; it does not duplicate those rules.
- The request form sends the entered ceiling as `maxPrice`; the status page displays server-returned quote, status, note and pool data. UI formatting/progress is not business pricing logic.
- The exact sourcing fields `maxPrice`, `quotedPrice`, `poolKey`, `statusNote`, `poolFilledAt` and `customer.region` appear in the model/route contract. The `customer.region` persistence behavior is the discrepancy above.
- AI usage entries for #117, #99, #127, #118 and #100 are present on their respective feature PR branches. The #102 queue has no implementation to log yet.

## Required human sign-off before #136 is complete

| Owner | Owner hand-check | Second member read | AI-USAGE row |
| --- | --- | --- | --- |
| M2 — #117 | [ ] | [ ] | Present on PR #142 branch |
| M3 — #99 and #127 | [ ] | [ ] | Present on PR #148 and #153 branches |
| M4 — #118 | [ ] | [ ] | Present on PR #140 branch |
| M5 — #100 | [ ] | [ ] | Present on PR #146 branch |
| M6 — #102, if built | N/A until implemented | N/A until implemented | N/A until implemented |

Each owner should explain the decision line without notes and have the second member verify the field names, server-owned prices/statuses, and service calls. The #127 model-stub tests do not replace the human review or a live concurrency check.
