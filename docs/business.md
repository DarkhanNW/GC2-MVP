# Business case — 100-Yard Apparel

> **Final Project (v2).** 4.1 traces our GC1 proposal to the build; 4.3 lists the rules the server enforces, with our reasons; 4.6 holds the sourcing numbers. The reasoning in this file is our own (AI-use policy rule 6).

## 4.1 GC1 traceability

| From GC1 | What we wrote in GC1 | Where it shows up in the build |
| --- | --- | --- |
| Target market | "Young adults, ages 18-34 years old, primarily Gen Z and younger Millennials … fans of the National Football League (NFL), earn between Php 20,000 - Php 60,000 in monthly personal income, and are based in … Metro Manila, Cebu and Davao … comfortable buying through online channels such as Shopee, Lazada, Ebay, Instagram, and Tiktok." | Phone-first layout, because this group shops on Shopee, Lazada and TikTok from their phones. Prices in pesos with no conversion. GCash, Maya and COD as payment choices, the methods this market already uses. Shipping regions cover Metro Manila, Cebu (Visayas) and Davao (Mindanao). |
| Problem statement | "NFL apparel and merchandise are difficult to purchase locally due to an unserviced market, often requiring international shipping from 3rd party commerce … there is a heavy lack of specialized local competitors." | The whole Browse → Save flow is local: the customer checks out in pesos and gets a Philippine shipping fee, with no foreign site or customs. Stock shown per size before they pay (Detail). |
| Value proposition | "Make popular NFL apparel more accessible, affordable, and locally available to Filipino fans … mix the themes of team pride and everyday-street wear." Homepage line: "The NFL gear your city doesn't stock." | Read on Home (headline and tagline "Built for the Bowl"). Experienced on List (categories Team Jerseys, Hoodies & Fleece, Tees & Tops; search by team) and on Checkout (local shipping fee shown before the order is placed). |
| Monetization model | "Direct sales or markup model … Multiple revenues … will come from pre-order fees and special sourcing commissions, premium packages on limited offers and transparent shipping costs." | **Direct sales with markup:** money is computed in `calculateTotals()` (`server/services/totals.js`), called by `POST /api/orders`: product price × quantity plus the region's shipping fee. Product prices carry our markup. **Special sourcing commissions:** `quoteRequest()` in `server/services/sourcing.js`, called by `POST /api/sourcing-requests` (Special Sourcing screen, `request.html`), sets `quotedPrice` = our featured catalog price + a ₱300 convenience fee (see 4.6); customers pay only once their pool fills (`joinPool()`), with no deposit. Catalog revenue is reported on the owner screen from `GET /api/metrics`. |
| Core platform features | A. Product catalog with details | Built now: List and Detail screens, `GET /api/products`, `GET /api/products/:id` |
| | B. Search and filter by price, color, team and size | Built now: search (`?q=`, matches team), category filter, sort by price. Filter by color and size: next step beyond the Final Project scope |
| | C. Choose sizes, colors and variations | Built now: size selection on Detail. Colors: next step beyond the Final Project scope |
| | D. Availability shown in real time | Built now: per-size stock and In Stock / Low Stock / Sold Out badges from the server (revenue feature 1) |
| | E. Cart and checkout | Built now: Cart, Checkout, Confirmation screens; `POST /api/orders` |
| | F. Secure accounts | Not built: next step beyond the Final Project scope (customers check out without an account) |
| | G. Online payment (QRPH, PayMaya) | Built as a simulated choice: Checkout offers GCash, Maya or COD ("Payment Method (Simulated)"), and `POST /api/orders` accepts only those three. A real payment gateway is a next step beyond the Final Project scope |
| | H. Order tracking | Partly: special-sourcing requests are tracked on `request-status.html?id=` (status badge, "N of M spots filled, ships when full", pooling → ordered → ready → completed). Catalog orders are saved as `pending` and read back on Confirmation by id; a tracking timeline for them is a next step beyond the Final Project scope |
| | I. Admin stock tracking | Built now: owner screen with orders list and low-stock items (`GET /api/metrics`) |
| | J. Pre-order system | Built: special-sourcing requests are our pre-orders. The customer requests an item we don't stock on `request.html` (`POST /api/sourcing-requests`) and pays nothing until the pool fills (`joinPool()`). Catalog items marked `preOrder` show a Pre-order badge |
| | K. Back-in-stock notifications | Not built: next step beyond the Final Project scope (the owner screen lists sold-out sizes for restocking) |

## 4.2 Funnel map

| Stage | Screen | Page elements used, and why those | Endpoint behind it | The number it moves |
| --- | --- | --- | --- | --- |
| Browse | List | Search field, category chips, sort dropdown, result count, and product cards. These let shoppers narrow the catalog, compare prices, and see availability before opening a product. Cards expose image, name, team, price, and status to support the click into Detail. | `GET /api/products` | Click-through to Detail |
| Select | Detail, Cart | Detail: image, title, team/category, price, status badge, description, size buttons with stock states, “Only N left,” disabled sold-out sizes, Add to Cart CTA, and toast. Cart: line items, quantity controls, remove action, subtotal, and checkout CTA. These confirm product details, prevent invalid size choices, and let shoppers review/edit before checkout. | `GET /api/products/:id` | Add-to-cart rate |
| Confirm | Checkout (`checkout.html`) | The customer form collects delivery and contact details, while inline validation messages show which fields need correction. A region dropdown prevents unsupported shipping locations. The order summary shows the estimated product subtotal, shipping fee, and total before purchase. Shipping becomes free (₱0) when the subtotal reaches the selected region's `freeShippingMin` threshold. Customers can choose simulated GCash, Maya, or COD payment. The Place Order button is disabled during submission to prevent duplicate requests. | `GET /api/shipping-tiers` retrieves shipping regions, fees, and free-shipping thresholds. `POST /api/orders` validates customer information, items, and payment method; retrieves current product prices from MongoDB; checks and reduces stock in a transaction; and recalculates the final total using `calculateTotals()`. If there is insufficient stock, the server rejects the request with `409 Conflict`, preventing overselling. | Checkout completion rate — the proportion of customers reaching Checkout who successfully place an order. |
| Save | Confirmation (`confirmation.html`) | The page retrieves and displays the saved order number, purchased products, sizes, quantities, and server-confirmed subtotal, shipping fee, and total. Customers can verify that their order was saved correctly rather than relying on the estimated Checkout total. The Cart is cleared after successful submission to prevent previously purchased items from remaining in it. | `POST /api/orders` creates the order in MongoDB and returns `201 Created`. `GET /api/orders/:id` retrieves the saved order for display on Confirmation. | Completed orders — the number of orders successfully saved. Average order value (AOV) — the average final saved order `total`, including shipping, consistent with `GET /api/metrics`. |


## 4.3 Business rules

| Business rule | Reason | Enforced where (route/function) | What the customer sees when it applies |
| --- | --- | --- | --- |
| Nobody can buy more of a size than we have. | Stock arrives in small imported batches, so a restock takes weeks; overselling would leave us owing a paid customer a jersey that arrives weeks late, which hurts customer relations. | `POST /api/orders` (stock check inside the transaction) | Detail shows "Only N left" or disables the size; if stock ran out meanwhile, Checkout shows which item and size and the order is refused (409) |
| Shipping depends on where you live. Fees: Metro Manila ₱100, Luzon ₱130, Visayas ₱160, Mindanao ₱180. | A flat fee based on Metro Manila's ₱100 would not cover longer deliveries, so we would lose money on Visayas and Mindanao orders. | `calculateTotals()`, reading `shippingTiers` | Checkout shows the shipping fee for the region they pick before they place the order |
| Free shipping for catalog orders with a subtotal of at least ₱5,000. Sourcing requests always pay the full regional fee (#147). | Most expensive individual items are below ₱5,000, encouraging customers to purchase at least two items to qualify. Our profit on the least profitable qualifying order is ₱1,228; free shipping costs at most ₱180 (15% of it), so the threshold stays at ₱5,000 (see 4.6). | `calculateTotals()` reads `freeShippingMin` from the shipping-tier document. | Shipping shows FREE; below the line, a hint shows how much more to add |
| Up to 3 of one item and size per order. | Stock arrives in small imported batches; this limits scalpers while accommodating families or friends buying as a group. | `POST /api/orders` validation | Quantity control stops at the limit; the server refuses more with 400 |
| We only deliver within the Philippines. | Our customers are Filipino fans (GC1 target market); delivering abroad would need international couriers and radically increase our shipping costs. | `POST /api/orders` validation (region must be an active tier) | Region is a dropdown of our four regions; anything else is refused with 400 |
| If a size is running low, say so. Low-stock mark: 3 units. | One customer can buy up to 3 of a size in a single order, so at 3 units left one order could wipe out the rest of the stock. | Product `status` computed in `GET /api/products` and `/:id` | Low Stock badge on List; "Only N left" on Detail |
| Prices are ours, not the browser's. | If the server used the price the browser sent, a customer could edit the page and buy products at a price they set themselves. | `calculateTotals()` uses database prices only | The total on Confirmation is the server's total, even if the page showed something else |

### Free-shipping threshold: change locations

The owner can change the free-shipping threshold by editing the `freeShippingMin` value on the relevant documents in the MongoDB Atlas `shippingTiers` collection. The change applies to the next order without requiring a redeployment.

The `FREE_SHIPPING_MIN` constant in `server/seed.js` provides the default threshold of ₱5,000 when creating a fresh database (centralized in [PR #83](https://github.com/DarkhanNW/GC2-MVP/pull/83)). Rerunning `seed.js` resets all four region documents to this default, so it should not be rerun just to change the threshold in an existing database.

Setting `freeShippingMin` to `0` disables free shipping for that region. Free shipping applies to catalog orders only; sourcing requests always pay the full regional fee.


## 4.4 Revenue features, with a number

### Feature 1: Inventory Counter

The inventory counter tracks available stock for each product size. Based on our seeded inventory, Sunday Showdown Home Jersey is priced at ₱3,200, with 2 units remaining in size M. The system identifies this as low stock because our threshold is 3 units.

For example, if a customer successfully orders 1 size M jersey:

- Product price: ₱3,200
- Initial size M stock: 2 units
- Quantity ordered: 1 unit
- Remaining size M stock: 1 unit
- Updated total product stock: 20 units

So, the inventory counter updates stock after a successful order and helps prevent customers from purchasing more units than are available.

**Margin.** This jersey sells for ₱3,200 and costs ₱2,477 landed, so it earns ₱723 (see 4.6).

**Decision.** The low-stock mark costs ₱0 to run, because the server already computes `status`. It earns money if it converts at least one hesitant buyer per restock cycle (₱723). We keep it at 3 units because 3 is also the per-order limit, so one order can take the last of a size. We reorder when a size reaches 3 (4.5).

**What would change it.** We assume a restock takes about 6 weeks (order, US parcel to our forwarder, sea freight, customs, delivery to Manila) and that one size sells about 0.5 units per week. That is 3 units sold while we wait, which is why the mark is 3. We would raise the mark to 4 or more if one size sold more than 3 units during the lead time, because the warning would then come too late to reorder.

### Feature 2: Tiered Shipping by Region

Our shipping fees depend on the customer's delivery region. Metro Manila has a ₱100 fee, Luzon ₱130, Visayas ₱160, and Mindanao ₱180. Orders with a subtotal of ₱5,000 or more qualify for free shipping.

For example, a customer from Metro Manila orders:

- 1 Sunday Showdown Home Jersey: ₱3,200
- 1 Endzone Pullover Hoodie: ₱2,800
- Subtotal: ₱6,000
- Shipping fee: FREE
- Final order total: ₱6,000

For comparison, purchasing only the jersey would result in a ₱3,200 subtotal plus ₱100 shipping, giving a total of ₱3,300.

So, the free-shipping threshold affects the final amount customers pay, while regional shipping rates determine the additional cost for orders below the threshold.

**Margin.** The jersey sells for ₱3,200 and costs ₱2,477 landed, so we earn ₱723. The hoodie sells for ₱2,800 and costs ₱2,036, so we earn ₱764 (see 4.6).

**Decision.** A jersey-only buyer in Metro Manila pays ₱3,200 + ₱100 shipping. Free shipping asks them to add about ₱1,800 more, and a tee alone cannot do that (our most expensive tee is ₱1,450, so ₱3,200 + ₱1,450 = ₱4,650). Only a hoodie or a second jersey gets them over the line. If they add the Endzone hoodie, we earn ₱764 and give up ₱100 (Mindanao: ₱180), so the order nets ₱664 to ₱584 more. The lowest-margin item that actually gets a jersey buyer over ₱5,000 is the Sideline Zip hoodie at ₱614, still more than the highest fee of ₱180. So the ₱5,000 line pays for itself if at least 29% of qualifying buyers add an item because of it (₱180 ÷ ₱614 = 29.3%), and 24% if the item is the Endzone hoodie (₱180 ÷ ₱764). We keep the threshold at ₱5,000 (4.6 checks the full baskets).

**What would change it.** We would raise the ₱5,000 threshold, or cap or remove free shipping for that region, if any region's shipping cost passed ₱614 (the lowest margin of an item that gets a jersey buyer over the line), or if the margin on our cheapest item fell below ₱180. Raising the regional fee would not help here, because free shipping sets the customer's fee to ₱0 on those orders. We would only raise a regional fee if the courier's actual rate went above the fee we charge on orders under ₱5,000.

## 4.5 What the owner does with the numbers
Values are from our test orders (MVP, no real sales yet)

| Number | Value from our data | Decision it supports |
| --- | --- | --- |
| Number of orders | 2 | When orders in a week are below 10, fewer than one order per product (we sell 10 products), the owner promotes chosen products on TikTok and Instagram to increase sales, because our GC1 target market (18–34, Shopee/IG/TikTok shoppers) already uses these. |
| Total revenue | ₱4,680 | When revenue since the last restock reaches the total price of 1 QTY ordered per product or more, in this case ₱25,290.00, the owner places the next overseas order, because this ensures that the business has generated sufficient sales to cover the cost of replacing initial product assortment, whilst keeping capital expenditures low. |
| Average order value | ₱2,340 | When average order value stays below ₱5,000, the owner promotes how many items a customer needs to buy to qualify for free shipping, because our free-shipping threshold is ₱5,000. |
| Top-selling item | Sunday Showdown Home Jersey (1 sold) | When one item sells 3 units or more within a restocking cycle, the owner prioritizes its restocking as the 3-per-purchase limit indicates sufficient customer demand if demand for the product is 3 or more. (indicates full-purchase, or purchases between multiple customers sufficiently) |
| Items low on stock | 17 sizes at or below 3; 2 sold out as our test order (MVP) (Cold Front Fleece Hoodie M, Midnight Alternate Jersey M) | When a size reaches our low-stock mark of 3, the owner reorders due to our small order batches. |


## 4.6 Sourcing numbers (special-sourcing requests, #134)

These are the constants behind `quoteRequest()`, `joinPool()` and `poolShipping()` in `server/services/sourcing.js`. All peso figures use **₱60 = US$1** and are rounded to the nearest peso.

### Assumptions

- **Supplier cost.** Licensed NFL wholesale prices are not public (licensed wholesalers sell only to approved retailer accounts), so we estimate supplier cost from retail list prices: **list price ÷ (1 + retailer markup)**, using a retailer markup of 150% on jerseys, 70% on tees and 50% on hoodies (group assumption). Tees and hoodies use licensed MLB items as a price proxy.
- **We sell out-of-season Game jerseys and team gear**, which is why we can buy cheaper from overseas. We apply a **40% off-season discount** to supplier cost, below the 53% clearance discount we found on a licensed jersey listing ($82.64 vs $174.99 list). Our clearance evidence is for a jersey; we assume the same 40% applies to tees and hoodies.
- **Import charges.** Commercial shipments are over the ₱10,000 de minimis, so we pay **15% duty** (knitted apparel, HS chapter 61) and **12% VAT** on goods + freight + duty.
- **Shipping.** Catalog stock and pooled special orders travel together by commercial sea freight (LCL, US$120–180 per CBM, +25% Q4 peak surcharge). A pool rides along with our next merchandise shipment instead of paying the LCL minimum on its own. Customers who choose to wait for a pool are willing to wait for the product, so we use slow, cheap freight.

### Landed cost per item

| | Jersey | Tee | Hoodie |
| --- | --- | --- | --- |
| Retail list price | $130 (Game jersey) | $27.99 | $59.99 |
| Supplier cost (list ÷ (1 + markup)) | ₱3,120 | ₱988 | ₱2,400 |
| After 40% off-season discount | ₱1,872 | ₱593 | ₱1,440 |
| + Overseas freight (pooled, per item) | ₱51 | ₱34 | ₱141 |
| + Duty 15% | ₱288 | ₱94 | ₱237 |
| + VAT 12% | ₱265 | ₱86 | ₱218 |
| **Landed cost, catalog stock** | **₱2,477** | **₱807** | **₱2,036** |
| + Special-order handling (₱760 ÷ 6) | ₱127 | ₱127 | ₱127 |
| **Landed cost, special order** | **₱2,604** | **₱934** | **₱2,163** |
(₱2,477 is the catalog landed cost before the ₱127 special-order share; ₱2,604 is the special-order landed cost, which adds it.)

Our current catalog prices in `server/seed.js` stay as they are: every item sells above its landed cost (jerseys ₱623–923 profit, tees ₱383–643, hoodies ₱614–914).

### Overseas shipping per item: `shippingSolo` vs `shippingPooled`

| Category | `shippingSolo` | `shippingPooled` |
| --- | --- | --- |
| `jerseys` | ₱3,300 | ₱51 |
| `tees` | ₱3,300 | ₱34 |
| `hoodies` | ₱4,200 | ₱141 |

- **Solo** is what one item costs to ship from the US alone by economy post: US$40–55 for 0.5 kg (tee, jersey) and US$55–70 for 1 kg (packed hoodie). We use the high end of each range because we buy in Q4 peak season, a bulky hoodie is billed by volume, and we would rather overstate the cost than understate it. Solo is display only: no customer pays it.
- **Pooled** is the item's share of our sea-freight shipment by volume (our estimates: tee ≈ 0.003 CBM, jersey ≈ 0.0045 CBM, hoodie ≈ 0.0125 CBM packed, at US$150/CBM + 25% Q4). It is included in `quotedPrice`.

### `POOL_TARGET` = 6

Each special order has a fixed cost that does not depend on quantity:

| Fixed cost per special order | ₱ |
| --- | --- |
| Our time: finding, ordering and tracking the item (estimate: 2 hrs at the NCR minimum wage, ₱755 ÷ 8) | 189 |
| US parcel from the supplier to our forwarder (USPS Ground Advantage, 1 lb, US$8.74) | 524 |
| Customs brokerage (rides in the merchandise shipment, which already pays one entry fee) | 0 |
| Receiving and sorting the special order in Manila (estimate: 0.5 hr) | 47 |
| **Total** | **760** |

We let each item carry ₱150 of that cost: ₱760 ÷ ₱150 = 5.07, rounded up to **6**. Six is a balance between saving costs and how long customers wait for demand to build. We also only order once the pool fills, so we never buy stock nobody committed to. Customers pay when the pool reaches its target (no deposit).

### `quotedPrice` per category

**`quotedPrice` = our featured catalog price + a ₱300 convenience fee.** Special orders are anchored to the catalog price customers already know (our featured item in each category). The ₱300 fee pays for pre-ordering an item we do not stock, with no deposit; special items are also likely to be in higher demand. It is about double the ₱127 extra handling a special order costs us.

| Category | Featured catalog price | `quotedPrice` | Landed (special order) | Profit per item |
| --- | --- | --- | --- | --- |
| `jerseys` | ₱3,200 (Sunday Showdown Home) | **₱3,500** | ₱2,604 | ₱896 |
| `hoodies` | ₱2,800 (Endzone Pullover) | **₱3,100** | ₱2,163 | ₱937 |
| `tees` | ₱1,250 (Tailgate Graphic) | **₱1,550** | ₱934 | ₱616 |

**Our advantage over buying direct.** A fan buying the same item alone from the US pays the list price plus solo shipping: about ₱11,100 for a Game jersey (₱7,800 + ₱3,300), ₱7,799 for a hoodie and ₱4,979 for a tee. Each single item is under the ₱10,000 de minimis, so the fan pays no duty or VAT on it; our customer pays ₱3,500, ₱3,100 and ₱1,550, saving ₱7,600, ₱4,699 and ₱3,429 per item (before local delivery, which both pay). The saving comes from two things: pooled shipping (₱34–141 per item instead of ₱3,300–4,200) and buying out-of-season stock at a discount. Caveat: if the item is sold by a retailer that offers free international shipping to the Philippines (Amazon has offered this on eligible items for orders of US$49 or more), the fan's shipping cost drops to ₱0 and the saving is only the price difference (₱7,800 vs ₱3,500 for a jersey). That is what a Shopee seller handling requests one by one cannot match: we pool demand and buy off-season, so we price below what a fan pays importing alone.

### Decision with a number: free-shipping threshold

| Qualifying basket (≥ ₱5,000) | Subtotal | Profit | After ₱180 free shipping |
| --- | --- | --- | --- |
| 2 × Sideline Zip hoodie (lowest profit) | ₱5,300 | ₱1,228 | ₱1,048 |
| Retro jersey + Sideline Zip hoodie | ₱5,750 | ₱1,237 | ₱1,057 |
| Sideline Zip hoodie + 2 × Fourth Quarter tee | ₱5,030 | ₱1,380 | ₱1,200 |
| 4 × Tailgate tee (2 sizes) | ₱5,000 | ₱1,772 | ₱1,592 |

Our profit on the least profitable qualifying order is ₱1,228; free shipping costs at most ₱180 (15% of it), so the threshold stays at ₱5,000.

### Decision with a number: sourcing

**Price.** Our price is landed cost plus margin: jerseys ₱2,604 + ₱896 = ₱3,500, hoodies ₱2,163 + ₱937 = ₱3,100, tees ₱934 + ₱616 = ₱1,550.

**Pool target.** Each special order carries ₱760 of fixed cost. At 1 request that is ₱760 per item, which cuts the jersey profit to ₱263 (₱3,500 − ₱2,477 − ₱760). At 6 requests it is ₱127 per item and the jersey profit is ₱896. We keep `POOL_TARGET` at 6 because that is the smallest pool where the fixed cost per item is at most ₱150.

**What would change it.** The target is the fixed cost ÷ ₱150, rounded up. If fixed cost rose to ₱1,000, the target would become 7. If it fell to ₱600, it would become 4.