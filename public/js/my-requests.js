import { api } from "./api.js";
import { renderChrome, emptyState } from "./components.js";
import { escapeHTML } from "./ui.js";
import { categoryLabel } from "./catalog.js";
import { getSavedRequestIds, removeRequestId } from "./my-requests-store.js";

renderChrome({ active: "my-requests" });

const root = document.getElementById("my-requests-root");

// Same labels and badge colours as the request status page.
const STATUS_META = Object.freeze({
  declined: { label: "Declined", badgeClass: "badge--declined" },
  pooling: { label: "Pooling", badgeClass: "badge--pooling" },
  ordered: { label: "Ordered", badgeClass: "badge--ordered" },
  ready: { label: "Ready", badgeClass: "badge--ready" },
  completed: { label: "Completed", badgeClass: "badge--completed" },
  cancelled: { label: "Cancelled", badgeClass: "badge--cancelled" },
});

let teamsPromise = null;

renderList();

// "philadelphia-eagles" -> "Philadelphia Eagles", used when /api/teams fails.
function formatTeam(slug) {
  return String(slug ?? "")
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

// Load team names once for all rows. Never rejects: on failure rows fall
// back to the formatted slug.
function loadTeamNames() {
  if (!teamsPromise) {
    teamsPromise = api("/api/teams")
      .then((teams) => (Array.isArray(teams) ? new Map(teams.map((t) => [t.slug, t.name])) : new Map()))
      .catch(() => new Map());
  }
  return teamsPromise;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

function renderEmpty({ removedSome = false } = {}) {
  root.innerHTML = emptyState({
    title: "No saved requests yet",
    message: removedSome
      ? "The requests saved in this browser no longer exist."
      : "When you send a special sourcing request from this browser, it will show up here.",
    action: `<a class="btn btn--primary" href="request.html">Make a sourcing request</a>`,
  });
}

function renderList() {
  const ids = getSavedRequestIds();
  if (ids.length === 0) {
    renderEmpty();
    return;
  }

  const list = document.createElement("ul");
  list.className = "my-requests__list";
  root.replaceChildren(list);

  loadTeamNames();
  for (const id of ids) {
    const row = document.createElement("li");
    row.className = "card my-requests__row";
    list.append(row);
    loadRow(id, row);
  }
}

function skeletonRow() {
  return `
    <div aria-hidden="true">
      <div class="skeleton sk-line" style="width:40%"></div>
      <div class="skeleton sk-line" style="width:65%;height:22px;margin-top:10px"></div>
      <div class="skeleton sk-line" style="width:80%;margin-top:10px"></div>
    </div>
    <span class="sr-only">Loading request</span>`;
}

function rowHTML(id, req, teamNames) {
  const teamName = teamNames.get(req.team) || formatTeam(req.team) || "Custom request";
  const status = String(req.status ?? "");
  const meta = STATUS_META[status] || { label: status || "Unknown", badgeClass: "" };
  const sent = formatDate(req.createdAt);
  const details = [
    categoryLabel(req.category),
    req.size ? `Size ${req.size}` : "",
    req.qty ? `Qty ${req.qty}` : "",
    sent ? `Sent ${sent}` : "",
  ].filter(Boolean).join(" · ");

  return `
    <div class="my-requests__head">
      <div>
        <p class="confirm__no">Request #${escapeHTML(id)}</p>
        <h2 class="my-requests__team">${escapeHTML(teamName)}</h2>
      </div>
      <span class="badge my-requests__badge ${meta.badgeClass}">${escapeHTML(meta.label)}</span>
    </div>
    <p class="my-requests__meta">${escapeHTML(details)}</p>
    <a class="btn btn--ghost my-requests__link" href="request-status.html?id=${encodeURIComponent(id)}">View status</a>`;
}

function rowErrorHTML(id, err) {
  const message = err?.error || err?.message || "We couldn't load this request right now.";
  return `
    <p class="confirm__no">Request #${escapeHTML(id)}</p>
    <p class="my-requests__error" role="alert">${escapeHTML(message)}</p>
    <div class="my-requests__actions">
      <button class="btn btn--primary" type="button" data-retry>Try again</button>
      <a class="btn btn--ghost" href="request-status.html?id=${encodeURIComponent(id)}">Open status page</a>
    </div>`;
}

// Fetch one request and fill its row. Each row loads and fails on its own,
// so one bad request does not hide the others.
async function loadRow(id, row) {
  row.setAttribute("aria-busy", "true");
  row.innerHTML = skeletonRow();

  try {
    const [req, teamNames] = await Promise.all([
      api("/api/sourcing-requests/" + encodeURIComponent(id)),
      loadTeamNames(),
    ]);
    if (!req || typeof req !== "object") {
      throw new Error("Unexpected response from server.");
    }
    row.innerHTML = rowHTML(id, req, teamNames);
  } catch (err) {
    if (err?.status === 404) {
      // The server no longer has this request: forget it.
      removeRequestId(id);
      row.remove();
      if (!root.querySelector(".my-requests__row")) renderEmpty({ removedSome: true });
      return;
    }
    row.innerHTML = rowErrorHTML(id, err);
    row.querySelector("[data-retry]")?.addEventListener("click", () => loadRow(id, row));
  } finally {
    row.removeAttribute("aria-busy");
  }
}
