import { test, expect } from "@playwright/test";
import { collectErrors } from "../helpers/api-stub.js";

const requestId = "6650f2000000000000000002";

const teams = [
  { slug: "philadelphia-eagles", name: "Philadelphia Eagles" },
  { slug: "kansas-city-chiefs", name: "Kansas City Chiefs" }
];

const regions = [
  { region: "Metro Manila", fee: 100, freeShippingMin: 5000 },
  { region: "Luzon", fee: 130, freeShippingMin: 5000 }
];

// Mock the dropdown APIs.
async function mockOptions(page) {
  await page.route("**/api/teams", route =>
    route.fulfill({
      status: 200,
      json: teams
    })
  );

  await page.route("**/api/shipping-tiers", route =>
    route.fulfill({
      status: 200,
      json: regions
    })
  );
}

// Open the form with working dropdowns.
async function setupRequest(page, url = "/request.html") {
  await mockOptions(page);
  await page.goto(url);

  await expect(page.locator("#team")).toBeEnabled();
  await expect(page.locator("#region")).toBeEnabled();
  await expect(page.locator("#submit-button")).toBeEnabled();
}

// Fill in a valid sourcing request.
async function fillRequest(page, maxPrice = 4000) {
  await page.locator("#name").fill("Juan Dela Cruz");
  await page.locator("#mobile").fill("09171234567");
  await page.locator("#email").fill("juan@example.com");
  await page.locator("#region").selectOption("Metro Manila");

  await page.locator("#team").selectOption("philadelphia-eagles");
  await page.locator("#category").selectOption("jerseys");
  await page.locator("#size").selectOption("M");
  await page.locator("#qty").fill("2");
  await page.locator("#maxPrice").fill(String(maxPrice));
  await page.locator("#details").fill("Hurts #1, Kelly green");
}

// Mock the destination until the status page is merged.
async function mockStatusPage(page) {
  await page.route("**/request-status.html?*", route =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<html><body>Request status</body></html>"
    })
  );
}

test.describe("Special sourcing request form", () => {

  test("Loads teams and delivery regions", async ({ page }) => {
    const errors = collectErrors(page);

    await setupRequest(page);

    await expect(page.locator("#team option")).toHaveCount(3);
    await expect(page.locator("#region option")).toHaveCount(3);
    await expect(page.locator("#loading-message")).toBeEmpty();

    expect(errors).toEqual([]);
  });

  test("Pre-fills team, category and size from the URL", async ({ page }) => {
    const errors = collectErrors(page);

    await setupRequest(
      page,
      "/request.html?team=Eagles&category=jerseys&size=M"
    );

    await expect(page.locator("#team"))
      .toHaveValue("philadelphia-eagles");

    await expect(page.locator("#category"))
      .toHaveValue("jerseys");

    await expect(page.locator("#size"))
      .toHaveValue("M");

    expect(errors).toEqual([]);
  });

  test("Shows required-field errors without submitting", async ({ page }) => {
    const errors = collectErrors(page);
    let requests = 0;

    await page.route("**/api/sourcing-requests", route => {
      requests++;
      return route.fulfill({ status: 201, json: { _id: requestId } });
    });

    await setupRequest(page);
    await page.locator("#submit-button").click();

    for (const field of [
      "name", "mobile", "email", "region",
      "team", "category", "size", "maxPrice"
    ]) {
      await expect(page.locator(`#${field}-error`))
        .not.toBeEmpty();
    }

    expect(requests).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Rejects invalid quantity and maximum price", async ({ page }) => {
    await setupRequest(page);
    await fillRequest(page);

    await page.locator("#qty").fill("4");
    await page.locator("#maxPrice").fill("0");

    await page.locator("#submit-button").click();

    await expect(page.locator("#qty-error"))
      .toContainText("1 to 3");

    await expect(page.locator("#maxPrice-error"))
      .toContainText("positive whole-peso");

    await expect(page).toHaveURL(/request\.html$/);
  });

  test("Submits the correct request body and redirects on 201", async ({ page }) => {
    const errors = collectErrors(page);
    let requestBody;

    await mockStatusPage(page);

    await page.route("**/api/sourcing-requests", async route => {
      requestBody = route.request().postDataJSON();

      expect(route.request().method()).toBe("POST");

      await route.fulfill({
        status: 201,
        json: {
          _id: requestId,
          status: "pooling",
          quotedPrice: 3500,
          pool: { joined: 2, target: 6 }
        }
      });
    });

    await setupRequest(page);
    await fillRequest(page);

    await page.locator("#submit-button").click();

    await expect(page).toHaveURL(
      `/request-status.html?id=${requestId}`
    );

    expect(requestBody).toEqual({
      customer: {
        name: "Juan Dela Cruz",
        mobile: "09171234567",
        email: "juan@example.com",
        region: "Metro Manila"
      },
      team: "philadelphia-eagles",
      category: "jerseys",
      size: "M",
      qty: 2,
      details: "Hurts #1, Kelly green",
      maxPrice: 4000
    });

    expect(errors).toEqual([]);
  });

  test("Redirects declined requests on 201", async ({ page }) => {
    const errors = collectErrors(page);

    await mockStatusPage(page);

    await page.route("**/api/sourcing-requests", route =>
      route.fulfill({
        status: 201,
        json: {
          _id: requestId,
          status: "declined",
          quotedPrice: 3500,
          statusNote: "Lowest we can do is ₱3,500."
        }
      })
    );

    await setupRequest(page);
    await fillRequest(page, 1000);

    await page.locator("#submit-button").click();

    await expect(page).toHaveURL(
      `/request-status.html?id=${requestId}`
    );

    expect(errors).toEqual([]);
  });

  test("Shows server field errors beside the input", async ({ page }) => {
    await page.route("**/api/sourcing-requests", route =>
      route.fulfill({
        status: 400,
        json: {
          error: "Please select a valid shipping region.",
          field: "customer.region"
        }
      })
    );

    await setupRequest(page);
    await fillRequest(page);

    await page.locator("#submit-button").click();

    await expect(page.locator("#region-error"))
      .toHaveText("Please select a valid shipping region.");

    await expect(page.locator("#region"))
      .toHaveAttribute("aria-invalid", "true");

    await expect(page.locator("#submit-button")).toBeEnabled();

    await expect(page).toHaveURL(/request\.html$/);
  });

  test("Handles regions API failure and retries successfully", async ({ page }) => {
    let attempts = 0;

    await page.route("**/api/teams", route =>
      route.fulfill({ status: 200, json: teams })
    );

    await page.route("**/api/shipping-tiers", route => {
      attempts++;

      if (attempts === 1) {
        return route.fulfill({
          status: 500,
          json: { error: "Unable to load delivery regions." }
        });
      }

      return route.fulfill({
        status: 200,
        json: regions
      });
    });

    await page.goto("/request.html");

    await expect(page.locator("#loading-message"))
      .toContainText("Unable to load delivery regions.");

    await expect(page.locator("#retry-button")).toBeVisible();
    await expect(page.locator("#submit-button")).toBeDisabled();

    await page.locator("#retry-button").click();

    await expect(page.locator("#region")).toBeEnabled();
    await expect(page.locator("#submit-button")).toBeEnabled();
    await expect(page.locator("#retry-button")).toBeHidden();
  });

  test("Handles an empty region list", async ({ page }) => {
    await page.route("**/api/teams", route =>
      route.fulfill({ status: 200, json: teams })
    );

    await page.route("**/api/shipping-tiers", route =>
      route.fulfill({ status: 200, json: [] })
    );

    await page.goto("/request.html");

    await expect(page.locator("#loading-message"))
      .toContainText("No delivery regions are available.");

    await expect(page.locator("#retry-button")).toBeVisible();
    await expect(page.locator("#submit-button")).toBeDisabled();
  });

  test("Handles teams API failure", async ({ page }) => {
    await page.route("**/api/teams", route =>
      route.fulfill({
        status: 500,
        json: { error: "Unable to load teams." }
      })
    );

    await page.route("**/api/shipping-tiers", route =>
      route.fulfill({ status: 200, json: regions })
    );

    await page.goto("/request.html");

    await expect(page.locator("#loading-message"))
      .toContainText("Unable to load teams.");

    await expect(page.locator("#retry-button")).toBeVisible();
    await expect(page.locator("#team")).toBeDisabled();
    await expect(page.locator("#submit-button")).toBeDisabled();
  });

  test("Prevents duplicate submissions and stays locked after success", async ({ page }) => {
    const errors = collectErrors(page);
    let requests = 0;
    let releaseResponse;

    const responseGate = new Promise(resolve => {
      releaseResponse = resolve;
    });

    await mockStatusPage(page);

    await page.route("**/api/sourcing-requests", async route => {
      requests++;

      await responseGate;

      await route.fulfill({
        status: 201,
        json: {
          _id: requestId,
          status: "pooling"
        }
      });
    });

    await setupRequest(page);
    await fillRequest(page);

    // Detect if the submit button becomes enabled
    // again before the redirect.
    await page.locator("#submit-button").evaluate(button => {
      const observer = new MutationObserver(() => {
        if (!button.disabled) {
          sessionStorage.setItem("request-reenabled", "true");
        }
      });

      observer.observe(button, {
        attributes: true,
        attributeFilter: ["disabled"]
      });
    });

    try {
      await page.locator("#submit-button").click();

      await expect(page.locator("#submit-button"))
        .toBeDisabled();

      // Simulate another submission while the first is pending.
      await page.locator("#request-form").evaluate(form => {
        form.dispatchEvent(
          new Event("submit", {
            bubbles: true,
            cancelable: true
          })
        );
      });

      await expect.poll(() => requests).toBe(1);
    } finally {
      releaseResponse();
    }

    await expect(page).toHaveURL(
      `/request-status.html?id=${requestId}`
    );

    expect(requests).toBe(1);

    const reenabled = await page.evaluate(() =>
      sessionStorage.getItem("request-reenabled")
    );

    expect(reenabled).toBeNull();
    expect(errors).toEqual([]);
  });

  test("Fits a 375px mobile screen without overflow", async ({ page }) => {
    const errors = collectErrors(page);

    await page.setViewportSize({
      width: 375,
      height: 812
    });

    await setupRequest(page);

    await expect(page.locator("#request-form")).toBeVisible();

    const hasOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth
    );

    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

});