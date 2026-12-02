import { api } from "./api.js";
import { renderChrome } from "./components.js";
import { saveRequestId } from "./my-requests-store.js";

renderChrome({ active: "request" });

// Form elements
const form = document.getElementById("request-form");
const submitButton = document.getElementById("submit-button");
const retryButton = document.getElementById("retry-button");
const loadingMessage = document.getElementById("loading-message");
const submitError = document.getElementById("submit-error");

const fields = {
  name: document.getElementById("name"),
  mobile: document.getElementById("mobile"),
  email: document.getElementById("email"),
  region: document.getElementById("region"),
  team: document.getElementById("team"),
  category: document.getElementById("category"),
  size: document.getElementById("size"),
  qty: document.getElementById("qty"),
  maxPrice: document.getElementById("maxPrice"),
  details: document.getElementById("details")
};

let teams = [];
let regions = [];
let ready = false;
let loading = false;
let submitting = false;

const params = new URLSearchParams(window.location.search);

// Enable or disable submission
function updateSubmitButton() {
  submitButton.disabled = !ready || loading || submitting;
}

// Populate dropdown options safely
function populateSelect(select, placeholder, options) {
  select.replaceChildren(new Option(placeholder, ""));

  for (const option of options) {
    select.add(new Option(option.label, option.value));
  }
}

// Pre-fill fields from URL parameters
function prefillForm() {
  const teamParam = params.get("team");
  const categoryParam = params.get("category");
  const sizeParam = params.get("size");

  if (teamParam) {
    const normalized = teamParam.trim().toLowerCase();

    const exactMatch = teams.find(team =>
      team.slug === normalized ||
      team.name.toLowerCase() === normalized
    );

    const nicknameMatches = teams.filter(team =>
      team.name.toLowerCase().endsWith(` ${normalized}`)
    );

    const match = exactMatch ||
      (nicknameMatches.length === 1 ? nicknameMatches[0] : null);

    if (match) {
      fields.team.value = match.slug;
    }
  }

  if (["jerseys", "hoodies", "tees"].includes(categoryParam)) {
    fields.category.value = categoryParam;
  }

  if (["S", "M", "L", "XL", "XXL"].includes(sizeParam)) {
    fields.size.value = sizeParam;
  }
}

// Load NFL teams and shipping regions
async function loadOptions() {
  if (loading || submitting) return;

  loading = true;
  ready = false;

  retryButton.hidden = true;
  fields.team.disabled = true;
  fields.region.disabled = true;

  loadingMessage.textContent =
    "Loading teams and delivery regions...";

  populateSelect(fields.team, "Loading teams...", []);
  populateSelect(fields.region, "Loading regions...", []);

  updateSubmitButton();

  try {
    const [teamData, regionData] = await Promise.all([
      api("/api/teams"),
      api("/api/shipping-tiers")
    ]);

    if (!Array.isArray(teamData) || teamData.length === 0) {
      throw new Error("No NFL teams are available.");
    }

    if (!Array.isArray(regionData)) {
      throw new Error("Invalid delivery region data.");
    }

    teams = teamData;

    regions = regionData.filter(
      tier => tier.active !== false
    );

    if (regions.length === 0) {
      throw new Error("No delivery regions are available.");
    }

    populateSelect(
      fields.team,
      "Select your NFL team",
      teams.map(team => ({
        value: team.slug,
        label: team.name
      }))
    );

    populateSelect(
      fields.region,
      "Select your delivery region",
      regions.map(tier => ({
        value: tier.region,
        label: tier.region
      }))
    );

    fields.team.disabled = false;
    fields.region.disabled = false;

    prefillForm();

    ready = true;
    loadingMessage.textContent = "";

  } catch (err) {
    loadingMessage.textContent =
      `${err.error || err.message || "Unable to load form options."} Please try again.`;

    populateSelect(fields.team, "Teams unavailable", []);
    populateSelect(fields.region, "Regions unavailable", []);

    retryButton.hidden = false;

  } finally {
    loading = false;
    updateSubmitButton();
  }
}

// Clear previous validation errors
function clearErrors() {
  submitError.textContent = "";

  for (const key of Object.keys(fields)) {
    const errorElement = document.getElementById(`${key}-error`);

    if (errorElement) {
      errorElement.textContent = "";
    }

    fields[key].removeAttribute("aria-invalid");
  }
}

// Display an error beside its corresponding field
function showFieldError(field, message) {
  const key = field.replace(/^customer\./, "");

  if (!Object.hasOwn(fields, key)) {
    submitError.textContent = message;
    return;
  }

  const errorElement = document.getElementById(`${key}-error`);

  errorElement.textContent = message;
  fields[key].setAttribute("aria-invalid", "true");
}

// Collect only the fields allowed by the contract
function getRequestBody() {
  return {
    customer: {
      name: fields.name.value.trim(),
      mobile: fields.mobile.value.trim(),
      email: fields.email.value.trim(),
      region: fields.region.value
    },
    team: fields.team.value,
    category: fields.category.value,
    size: fields.size.value,
    qty: Number(fields.qty.value),
    details: fields.details.value.trim(),
    maxPrice: Number(fields.maxPrice.value)
  };
}

// Validate all fields in one pass
function validateRequest(body) {
  const errors = {};

  if (!body.customer.name) {
    errors.name = "Please enter your full name.";
  }

  if (!/^09\d{9}$/.test(body.customer.mobile)) {
    errors.mobile = "Enter a valid 11-digit PH mobile number.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customer.email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!regions.some(tier => tier.region === body.customer.region)) {
    errors.region = "Please select a delivery region.";
  }

  if (!teams.some(team => team.slug === body.team)) {
    errors.team = "Please select an NFL team.";
  }

  if (!["jerseys", "hoodies", "tees"].includes(body.category)) {
    errors.category = "Please select a product category.";
  }

  if (!["S", "M", "L", "XL", "XXL"].includes(body.size)) {
    errors.size = "Please select a size.";
  }

  if (
    !Number.isInteger(body.qty) ||
    body.qty < 1 ||
    body.qty > 3
  ) {
    errors.qty = "Quantity must be a whole number from 1 to 3.";
  }

  if (
    !Number.isInteger(body.maxPrice) ||
    body.maxPrice <= 0
  ) {
    errors.maxPrice = "Enter a positive whole-peso amount.";
  }

  if (fields.details.value.length > 500) {
    errors.details = "Details cannot exceed 500 characters.";
  }

  for (const [field, message] of Object.entries(errors)) {
    showFieldError(field, message);
  }

  const invalidField = form.querySelector('[aria-invalid="true"]');

  if (invalidField) {
    invalidField.focus();
  }

  return Object.keys(errors).length === 0;
}

// Submit sourcing request
async function submitRequest(event) {
  event.preventDefault();

  if (!ready || loading || submitting) return;

  clearErrors();

  const body = getRequestBody();

  if (!validateRequest(body)) return;

  submitting = true;
  updateSubmitButton();

  submitButton.textContent = "Submitting request...";

  let result;

  try {
    result = await api("/api/sourcing-requests", {
      method: "POST",
      body
    });

  } catch (err) {
    const message =
      err.error || err.message || "Unable to submit your request.";

    if (err.status === 400 && typeof err.field === "string") {
      showFieldError(err.field, message);

      const invalidField =
        form.querySelector('[aria-invalid="true"]');

      if (invalidField) invalidField.focus();

    } else {
      submitError.textContent = message;
    }

    submitting = false;
    submitButton.textContent = "Submit Sourcing Request";
    updateSubmitButton();

    return;
  }

  if (!result || !result._id) {
    submitError.textContent =
      "The server responded without a request ID. Check with support before submitting again.";
    return;
  }

  // Remember the id so the customer can find this request again
  // from My Requests.
  saveRequestId(result._id);

  // Both accepted and declined requests redirect.
  // Keep the button locked after success.
  window.location.href =
    `request-status.html?id=${encodeURIComponent(result._id)}`;
}

// Event listeners
form.addEventListener("submit", submitRequest);
retryButton.addEventListener("click", loadOptions);

// Initial page setup
loadOptions();