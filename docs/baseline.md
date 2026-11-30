# Baseline

Performed on a local server on `localhost:3000`

Date: November 9, 2026 at 9:00 AM
Commit SHA: 531f086506ad3ec8804593d1d9d95cae120f4339

Reran on the deployed site on `https://one00-yard-apparel.onrender.com`

Date: November 14, 2026 at 12:40 PM
Commit SHA: 6fa273a445aacbeb9df5a727132bf01be1767395

## Lighthouse mobile

`localhost:3000/list.html` and `https://one00-yard-apparel.onrender.com/list.html`

Chrome DevTools → Lighthouse → Mobile.

| Category | Local Score | Remote Score |
|---|---|---|
| Performance | 75 | 75 |
| Accessibility | 98 | 98 |
| Best Practices | 100 | 100 |

## First-load requests and transfer size

`localhost:3000/list.html` and `https://one00-yard-apparel.onrender.com/list.html`

Chrome DevTools → Network → Disable cache → reload page.

| Measure | Local Result | Remote Result |
|---|---|---|
| Total requests | 17 | 18 |
| Total transfer size | 43.2 kB | 32.4 kB |

## List route response time

`localhost:3000/list.html` and `https://one00-yard-apparel.onrender.com/list.html`

`GET /api/products`, measured from Chrome DevTools → Network.

| Run | Local Response time | Remote Response time |
|---|---|---|
| 1 | 48 ms | 129 ms |
| 2 | 62 ms | 119 ms |
| 3 | 54 ms | 103 ms |
| Median | 54 ms | 119 ms |

## Three known weaknesses

1. Requests are blocking the page's initial render, which may delay the Largest Contentful Paint. Deferring or inlining can move these network requests out of the critical path.
2. Layout shifts are occurring. They happen when elements move absent any user interaction. The causes of layout shifts, such as elements being added, removed, or their fonts changing as the page loads must be investigated thoroughly.
3. Critical requests are chained extensively. They can be avoided by reducing the length of chains, reducing the download size of resources, or deferring the download of unnecessary resources to improve page load.

No target scores. This is the honest starting point for later comparison.

## After real product photos (#112)

Performed on a local server on `localhost:3000` after PR #143 (real product photos) merged.

Date: November 30, 2026 at 4:43 PM
Commit SHA: 9db7dd0df91c0a82c27fd4ec9579cac88f18e710

### Lighthouse mobile (`localhost:3000/list.html`)

Chrome DevTools → Lighthouse → Mobile.

| Category | Nov 9 Local | Nov 30 Local (with photos) |
|---|---|---|
| Performance | 75 | 100 |
| Accessibility | 98 | 98 |
| Best Practices | 100 | 100 |

Core metrics on Nov 30: FCP 0.9 s, LCP 1.5 s, TBT 0 ms, CLS 0.002, Speed Index 0.9 s.

### First-load requests and transfer size (`localhost:3000/list.html`)

Chrome DevTools → Network → Disable cache → reload page.

| Measure | Nov 9 Local | Nov 30 Local (with photos) |
|---|---|---|
| Total requests | 17 | 27 |
| Total transfer size | 43.2 kB | 209.9 kB |

### List route response time (`GET /api/products`)

Chrome DevTools → Network.

| Run | Nov 9 Local Response time | Nov 30 Local Response time |
|---|---|---|
| 1 | 48 ms | 96 ms |
| 2 | 62 ms | 50 ms |
| 3 | 54 ms | 58 ms |
| Median | 54 ms | 58 ms |

### Image impact

- Scores did not drop after adding the real photos. Performance went from 75 to 100 (possibly caused by `?v=` cleanup in PR #95), Accessibility stayed at 98 (one heading-order warning; all product images have `alt` set to the product name), and Best Practices stayed at 100.
- First-load transfer size increased by 166.7 kB (43.2 kB to 209.9 kB) and requests increased by 10 (17 to 27). The 10 product WebP files (`800×800`, 9.8 to 32.3 kB each) account for 163.2 kB of that total.
- Lighthouse notes two image-related items for later optimization: the `800×800` files are larger than the `182×182` mobile card slots (estimated 135 KiB savings with responsive image sizes), and the first card image (LCP) has `loading="lazy"`.
