import { test, expect } from "@playwright/test";
import { collectErrors, overflowState } from "../helpers/api-stub.js";

const KEY = "100y-sourcing-requests";

const TEAMS = [
  { slug: "philadelphia-eagles", name: "Philadelphia Eagles" },
  { slug: "kansas-city-chiefs", name: "Kansas City Chiefs" },
];

const SHIPPING_TIERS = [
  { region: "Metro Manila", fee: 100, freeShippingMin: 5000 },
  { region: "Luzon", fee: 130, freeShippingMin: 5000 },
];

const POOLING = {
  _id: "6751a2b3c4d5e6f708090a11",
  customer: { name: "Juan Dela Cruz", mobile: "09171234567", email: "juan@example.com", region: "Metro Manila" },
  team: "philadelphia-eagles",
  category: "jerseys",
  size: "L",
  qty: 2,
  details: "Hurts #1",
  maxPrice: 4000,
  quotedPrice: 3500,
  poolKey: "philadelphia-eagles|jerseys",
  status: "pooling",
  statusNote: "Waiting for the pool to fill",
  pool: { joined: 5, target: 6, shippingSolo: 3300, shippingPooled: 51 },
  createdAt: "2026-11-25T03:40:00.000Z",
};

const DECLINED = {
  _id: "6751a2b3c4d5e6f708090a22",
  customer: { name: "Maria Santos", mobile: "09181234567", email: "maria@example.com", region: "Luzon" },
  team: "kansas-city-chiefs",
  category: "hoodies",
  size: "M",
  qty: 1,
  details: "",
  maxPrice: 3000,
  quotedPrice: 3500,
  poolKey: "kansas-city-chiefs|hoodies",
  status: "declined",
  statusNote: "Lowest we can do is ₱3,500",
  createdAt: "2026-11-26T04:10:00.000Z",
};

const MISSING_ID = "6751a2b3c4d5e6f708090aff";

/* Seed localStorage before any page script runs. Runs on every navigation
   in the test, so use it only for tests that load one page. */
async function seedIds(page, value) {
  await page.addInitScript(([key, raw]) => {
    localStorage.setItem(key, raw);
  }, [KEY, typeof value === "string" ? value : JSON.stringify(value)]);
}

async function storedIds(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]"), KEY);
}

async function mockApi(page, {
  records = [POOLING, DECLINED],
  teamsStatus = 200,
  delay = 0,
  failFirst = [],
} = {}) {
  const calls = [];
  const failed = new Set();

  await page.route("**/api/teams", (route) => route.fulfill({
    status: teamsStatus,
    contentType: "application/json",
    body: JSON.stringify(teamsStatus >= 400 ? { error: "Teams unavailable" } : TEAMS),
  }));

  await page.route("**/api/shipping-tiers", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(SHIPPING_TIERS),
  }));

  await page.route("**/api/sourcing-requests/**", async (route) => {
    const url = new URL(route.request().url());
    const id = decodeURIComponent(url.pathname.slice("/api/sourcing-requests/".length));
    calls.push(id);
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));

    if (failFirst.includes(id) && !failed.has(id)) {
      failed.add(id);
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Database timeout" }),
      });
      return;
    }

    const record = records.find((r) => r._id === id);
    await route.fulfill({
      status: record ? 200 : 404,
      contentType: "application/json",
      body: JSON.stringify(record || { error: "Sourcing request not found." }),
    });
  });

  return calls;
}

let errors;

test.beforeEach(async ({ page }) => {
  errors = collectErrors(page);
});

test.afterEach(async ({}, testInfo) => {
  // Failed fetches (404 / 500) log console errors on purpose in these tests.
  if (/404|error|fails|no longer|blocked|corrupt/i.test(testInfo.title)) return;
  expect(errors).toEqual([]);
});

test.describe("My Requests page", () => {
  test("empty state when nothing is saved, with a link to make a request", async ({ page }) => {
    const calls = await mockApi(page);
    await page.goto("/my-requests.html");

    await expect(page.locator(".state__title")).toHaveText("No saved requests yet");
    await expect(page.locator('.state a[href="request.html"]')).toHaveText("Make a sourcing request");
    expect(calls).toEqual([]);
  });

  test("lists saved requests newest first with team, status, details and a status link", async ({ page }) => {
    await seedIds(page, [DECLINED._id, POOLING._id]);
    await mockApi(page);
    await page.goto("/my-requests.html");

    const rows = page.locator(".my-requests__row");
    await expect(rows).toHaveCount(2);

    await expect(rows.nth(0).locator(".my-requests__team")).toHaveText("Kansas City Chiefs");
    await expect(rows.nth(0).locator(".badge")).toHaveText("Declined");
    await expect(rows.nth(0).locator(".badge")).toHaveClass(/badge--declined/);
    await expect(rows.nth(0).locator(".my-requests__meta")).toContainText("Size M · Qty 1");

    await expect(rows.nth(1).locator(".my-requests__team")).toHaveText("Philadelphia Eagles");
    await expect(rows.nth(1).locator(".badge")).toHaveText("Pooling");
    await expect(rows.nth(1).locator(".my-requests__meta")).toContainText("Size L · Qty 2");
    await expect(rows.nth(1).locator(".my-requests__meta")).toContainText("Sent");
    await expect(rows.nth(1).locator(".my-requests__link"))
      .toHaveAttribute("href", `request-status.html?id=${POOLING._id}`);

    // Only the request summary is shown, never the customer's contact details.
    await expect(page.locator("#my-requests-root")).not.toContainText("juan@example.com");
    await expect(page.locator("#my-requests-root")).not.toContainText("09171234567");
  });

  test("shows a skeleton row while each request loads", async ({ page }) => {
    await seedIds(page, [POOLING._id]);
    await mockApi(page, { delay: 600 });
    await page.goto("/my-requests.html");

    await expect(page.locator(".my-requests__row .skeleton").first()).toBeVisible();
    await expect(page.locator(".my-requests__row")).toHaveAttribute("aria-busy", "true");
    await expect(page.locator(".my-requests__team")).toHaveText("Philadelphia Eagles");
    await expect(page.locator(".my-requests__row")).not.toHaveAttribute("aria-busy", "true");
  });

  test("error in one row shows its message and retry, and the other rows still load", async ({ page }) => {
    await seedIds(page, [POOLING._id, DECLINED._id]);
    const calls = await mockApi(page, { failFirst: [POOLING._id] });
    await page.goto("/my-requests.html");

    const rows = page.locator(".my-requests__row");
    await expect(rows.nth(0).locator(".my-requests__error")).toHaveText("Database timeout");
    await expect(rows.nth(0).locator(`a[href="request-status.html?id=${POOLING._id}"]`)).toBeVisible();
    await expect(rows.nth(1).locator(".my-requests__team")).toHaveText("Kansas City Chiefs");

    await rows.nth(0).locator("[data-retry]").click();
    await expect(rows.nth(0).locator(".my-requests__team")).toHaveText("Philadelphia Eagles");
    expect(calls.filter((id) => id === POOLING._id)).toHaveLength(2);
    expect(await storedIds(page)).toEqual([POOLING._id, DECLINED._id]);
  });

  test("a 404 drops that id from storage and from the list", async ({ page }) => {
    await seedIds(page, [MISSING_ID, POOLING._id]);
    await mockApi(page);
    await page.goto("/my-requests.html");

    await expect(page.locator(".my-requests__team")).toHaveText(["Philadelphia Eagles"]);
    await expect(page.locator(".my-requests__row")).toHaveCount(1);
    expect(await storedIds(page)).toEqual([POOLING._id]);
  });

  test("when every saved request is gone, shows an empty state saying they no longer exist", async ({ page }) => {
    await seedIds(page, [MISSING_ID]);
    await mockApi(page);
    await page.goto("/my-requests.html");

    await expect(page.locator(".state__title")).toHaveText("No saved requests yet");
    await expect(page.locator(".state")).toContainText("no longer exist");
    expect(await storedIds(page)).toEqual([]);
  });

  test("falls back to the formatted team slug when GET /api/teams fails", async ({ page }) => {
    await seedIds(page, [POOLING._id]);
    await mockApi(page, { teamsStatus: 500 });
    await page.goto("/my-requests.html");

    await expect(page.locator(".my-requests__team")).toHaveText("Philadelphia Eagles");
    await expect(page.locator(".badge")).toHaveText("Pooling");
  });

  test("escapes server values against XSS", async ({ page }) => {
    const payload = '<img src=x onerror="window.__xss=1">';
    const record = { ...POOLING, team: payload, status: payload, size: payload };
    await seedIds(page, [record._id]);
    await mockApi(page, { records: [record] });
    await page.goto("/my-requests.html");

    await expect(page.locator(".badge")).toHaveText(payload);
    await expect(page.locator(".my-requests__meta")).toContainText(payload);
    await expect(page.locator("#my-requests-root img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("corrupt or blocked storage falls back to the empty state", async ({ page }) => {
    await mockApi(page);

    // Not JSON at all.
    await seedIds(page, "{not json");
    await page.goto("/my-requests.html");
    await expect(page.locator(".state__title")).toHaveText("No saved requests yet");

    // Storage that throws on every access (e.g. blocked site data).
    const blocked = await page.context().newPage();
    await mockApi(blocked);
    await blocked.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() { throw new DOMException("Blocked", "SecurityError"); },
      });
    });
    const blockedErrors = collectErrors(blocked);
    await blocked.goto("/my-requests.html");
    await expect(blocked.locator(".state__title")).toHaveText("No saved requests yet");
    expect(blockedErrors.filter((e) => e.startsWith("pageerror"))).toEqual([]);
    await blocked.close();
  });

  test("ignores non-string, blank and duplicate ids in storage", async ({ page }) => {
    await seedIds(page, [POOLING._id, 42, "", "   ", null, POOLING._id, { id: 1 }]);
    const calls = await mockApi(page);
    await page.goto("/my-requests.html");

    await expect(page.locator(".my-requests__team")).toHaveText(["Philadelphia Eagles"]);
    expect(calls).toEqual([POOLING._id]);
  });

  test("header and footer link to My Requests, marked current on this page", async ({ page }) => {
    await mockApi(page);
    await page.goto("/my-requests.html");

    const navLink = page.locator('.site-nav a[href="my-requests.html"]');
    await expect(navLink).toHaveText("My Requests");
    await expect(navLink).toHaveAttribute("aria-current", "page");
    await expect(page.locator('.site-footer a[href="my-requests.html"]')).toHaveText("My Requests");

    await page.goto("/request.html");
    await expect(page.locator('.site-nav a[href="my-requests.html"]')).not.toHaveAttribute("aria-current", "page");
  });

  test("store keeps ids newest first, without duplicates, capped at 20", async ({ page }) => {
    await page.goto("/my-requests.html");
    const result = await page.evaluate(async () => {
      const store = await import("/js/my-requests-store.js");
      for (let i = 1; i <= 25; i += 1) store.saveRequestId(`id-${i}`);
      store.saveRequestId("id-10");
      store.saveRequestId("  ");
      store.saveRequestId(123);
      const ids = store.getSavedRequestIds();
      store.removeRequestId("id-25");
      return { ids, afterRemove: store.getSavedRequestIds() };
    });

    expect(result.ids).toHaveLength(20);
    expect(result.ids.slice(0, 3)).toEqual(["id-10", "id-25", "id-24"]);
    expect(result.ids).not.toContain("id-5");
    expect(new Set(result.ids).size).toBe(20);
    expect(result.afterRemove.slice(0, 2)).toEqual(["id-10", "id-24"]);
  });
});

test.describe("Saving and finding a request", () => {
  test("submitting the request form saves the new id before redirecting", async ({ page }) => {
    await page.addInitScript(([key, id]) => {
      // Seed once only; later page loads in this test must see what the form saved.
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, JSON.stringify([id]));
        sessionStorage.setItem("seeded", "1");
      }
    }, [KEY, DECLINED._id]);
    await mockApi(page);
    await page.route("**/api/sourcing-requests", (route) => route.fulfill({
      status: 201,
      json: { _id: POOLING._id, status: "pooling", quotedPrice: 3500, pool: { joined: 5, target: 6 } },
    }));

    await page.goto("/request.html");
    await expect(page.locator("#submit-button")).toBeEnabled();
    await page.locator("#name").fill("Juan Dela Cruz");
    await page.locator("#mobile").fill("09171234567");
    await page.locator("#email").fill("juan@example.com");
    await page.locator("#region").selectOption("Metro Manila");
    await page.locator("#team").selectOption("philadelphia-eagles");
    await page.locator("#category").selectOption("jerseys");
    await page.locator("#size").selectOption("L");
    await page.locator("#qty").fill("2");
    await page.locator("#maxPrice").fill("4000");
    await page.locator("#submit-button").click();

    await expect(page).toHaveURL(`/request-status.html?id=${POOLING._id}`);
    await expect(page.locator(".confirm__title")).toHaveText("Philadelphia Eagles");
    expect(await storedIds(page)).toEqual([POOLING._id, DECLINED._id]);

    await page.locator(".request-status__save-more").click();
    await expect(page).toHaveURL(/\/my-requests\.html$/);
    await expect(page.locator(".my-requests__team")).toHaveText(["Philadelphia Eagles", "Kansas City Chiefs"]);
  });

  test("status page copies its own link and links to My Requests", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await mockApi(page);
    await page.goto(`/request-status.html?id=${POOLING._id}&utm=test`);

    const save = page.locator(".request-status__save");
    await expect(save).toContainText("Save this link to check your request later");
    const expected = `http://127.0.0.1:4173/request-status.html?id=${POOLING._id}`;
    await expect(page.locator("#status-link")).toHaveValue(expected);
    await expect(save.locator('a[href="my-requests.html"]')).toBeVisible();

    await save.locator("[data-copy-link]").click();
    await expect(save.locator("[data-copy-message]")).toHaveText("Link copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  });

  test("status page selects the link when the clipboard is unavailable, and fits a 375px phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    });
    await mockApi(page);
    await page.goto(`/request-status.html?id=${POOLING._id}`);

    await page.locator("[data-copy-link]").click();
    await expect(page.locator("[data-copy-message]")).toContainText("The link is selected");
    const selected = await page.evaluate(() => {
      const input = document.querySelector("#status-link");
      return input.value.slice(input.selectionStart, input.selectionEnd);
    });
    expect(selected).toBe(`http://127.0.0.1:4173/request-status.html?id=${POOLING._id}`);

    let width = await overflowState(page);
    expect(width.scrollWidth).toBeLessThanOrEqual(width.innerWidth);

    await page.evaluate(([key, ids]) => localStorage.setItem(key, JSON.stringify(ids)),
      [KEY, [POOLING._id, DECLINED._id]]);
    await page.goto("/my-requests.html");
    await expect(page.locator(".my-requests__team")).toHaveText(["Philadelphia Eagles", "Kansas City Chiefs"]);
    width = await overflowState(page);
    expect(width.scrollWidth).toBeLessThanOrEqual(width.innerWidth);
  });
});
