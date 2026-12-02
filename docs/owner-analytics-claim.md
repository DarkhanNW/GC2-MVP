# Bonus: owner analytics screen (#123)

`owner.html` shows five numbers: orders, total revenue, average order value, top seller and low stock. All five are computed on the server by `GET /api/metrics` (`server/routes/metrics.js`, PRs #84 and #85) using MongoDB aggregation. `owner.js` only displays the returned values; its `.length` calls only count or trim the low-stock list the server already filtered.

- **Revenue** includes shipping, because the pipeline sums each order's `total`.
- **Average order value** is the server's `$avg` of the same `total`.
- **Zero orders:** the route returns 0 for orders and revenue (`t ? t.totalRevenue : 0` in `metrics.js`).
- **Cancelled orders:** not excluded yet. `Order.status` allows `cancelled`, but the totals pipeline has no status filter, so a cancelled order would still be counted. Nothing in the checkout flow sets that status today.
- **Top seller** is computed in `metrics.js`: it groups order items by product, sums the quantity sold, sorts by that quantity (highest first) and keeps one.

![Owner screen with the five metrics](owner-analytics.png)