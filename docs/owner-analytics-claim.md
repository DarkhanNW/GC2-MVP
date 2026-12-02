# Bonus: owner analytics screen (#123)

`owner.html` shows five numbers: orders, total revenue, average order value, top seller and low stock. All five are computed on the server by `GET /api/metrics` (`server/routes/metrics.js`, PRs #84 and #85) using MongoDB aggregation. `owner.js` only displays the returned values; its `.length` calls only count or trim the low-stock list the server already filtered.

These metrics cover **catalog orders only**. Special-sourcing requests are a separate collection and are not counted here.

## Where each number is computed (`server/routes/metrics.js`)

| Metric | Lines | How |
| --- | --- | --- |
| Orders, revenue, average order value | 9–18 | One `$group` over all orders: `$sum: 1`, `$sum: '$total'`, `$avg: '$total'` |
| Top seller | 19–30 | Groups order items by product, sums quantity, sorts highest first, keeps one |
| Low stock | 31–45 | Keeps sizes at or below the low-stock mark, lowest stock first |
| Zero-order handling | 48–56 | Falls back to 0 when there are no orders |

## Details

- **Revenue** includes shipping, because the pipeline sums each order's `total`.
- **Average order value** is the server's `$avg` of the same `total`.
- **Zero orders:** orders, revenue and average order value are all 0, and top seller is `null` (the card shows "None yet").
- **Cancelled orders:** not excluded yet. `Order.status` allows `cancelled`, but the totals pipeline has no status filter, so a cancelled order would still be counted. Nothing in the checkout flow sets that status today.
- **Top seller** is by **quantity sold, not revenue**. Sizes of the same product are combined into one total. Ties are broken alphabetically by product name (`name: 1`, line 28).
- **Low stock** counts every size whose stock is at or below `lowStockAt` (3), **including sizes at 0**. The card shows the total count and lists the first 3 sizes, lowest stock first. The **20** on the card is the number of product sizes whose stock is at or below 3 (including the two sold-out sizes at 0), counted across all products. It is not the number of products. The card lists only the first 3, lowest stock first: Cold Front Fleece Hoodie (M) 0, Midnight Alternate Jersey (M) 0, Fourth Quarter Tee (XXL) 1.

## Screenshot

Test snapshot taken on Dec 2, 2026 from my own test database (3 orders, ₱7,980). The reflection quotes the earlier test data (2 orders, ₱4,680). Both are test data, not real sales.

![Owner screen with the five metrics, test snapshot, Dec 2, 2026](owner-analytics.png)
