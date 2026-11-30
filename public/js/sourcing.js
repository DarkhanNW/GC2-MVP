import { api } from "./api.js";
import { emptyState, errorState } from "./components.js";
import { qs, money, escapeHTML } from "./ui.js";

const area = qs("#sourcing-area");
const message = qs("#sourcing-message");
let currentRequests = []; // the latest list from the server

// One click listener for every button in this section.
area.addEventListener("click", handleClick);

loadSourcing();

// FETCH: ask the server for the requests. This runs on its own, so a
// failure here does not blank the metrics or orders above.
async function loadSourcing() {
  area.innerHTML = "<p>Loading sourcing requests...</p>";
  try {
    const requests = await api("/api/sourcing-requests");
    currentRequests = requests;
    showSourcing(requests);
  } catch (err) {
    // Error state, with a retry button
    area.innerHTML = errorState(err);
    const retryButton = area.querySelector("[data-retry]");
    if (retryButton) {
      retryButton.addEventListener("click", loadSourcing);
    }
  }
}

// TRANSFORM + RENDER: sort requests into four groups, then build the HTML.
function showSourcing(requests) {
  // Empty state
  if (requests.length === 0) {
    area.innerHTML = emptyState({
      title: "No requests yet",
      message: "Sourcing requests will show up here when a customer sends one.",
    });
    return;
  }

  const ordered = [];
  const pooling = [];
  const finished = []; // ready, completed and cancelled
  const declined = [];
  for (const request of requests) {
    if (request.status === "ordered") {
      ordered.push(request);
    } else if (request.status === "pooling") {
      pooling.push(request);
    } else if (request.status === "declined") {
      declined.push(request);
    } else {
      finished.push(request);
    }
  }

  area.innerHTML =
    sectionHTML("Filled pools (ordered from supplier)", ordered.length,
      "No filled pools right now.", groupedHTML(ordered, "ordered")) +
    sectionHTML("Pools still filling", pooling.length,
      "No pools are filling right now.", groupedHTML(pooling, "pooling")) +
    sectionHTML("Arrived, completed or cancelled", finished.length,
      "Nothing here yet.", tableHTML(finished)) +
    sectionHTML("Declined (demand we're pricing out)", declined.length,
      "No declined requests.", tableHTML(declined));
}

function sectionHTML(title, count, emptyText, bodyHTML) {
  let html = `<h3 class="pool-section">${escapeHTML(title)} (${count})</h3>`;
  if (count === 0) {
    html += `<p class="metric__note">${escapeHTML(emptyText)}</p>`;
  } else {
    html += bodyHTML;
  }
  return html;
}

// Group requests by pool (poolKey is "<team>|<category>").
function groupByPool(list) {
  const groups = {};
  for (const request of list) {
    if (!groups[request.poolKey]) {
      groups[request.poolKey] = [];
    }
    groups[request.poolKey].push(request);
  }
  return groups;
}

function groupedHTML(list, kind) {
  const groups = groupByPool(list);
  let html = "";
  for (const poolKey in groups) {
    const group = groups[poolKey];

    let units = 0;
    for (const request of group) {
      units += request.qty;
    }

    let note = "";
    let poolButton = "";
    if (kind === "pooling" && group[0].pool) {
      // pool only exists on pooling requests
      note = group[0].pool.joined + " / " + group[0].pool.target + " units joined";
    } else if (kind === "ordered") {
      note = units + " units, pool filled";
      poolButton = `<button class="btn btn--primary" type="button" data-pool="${escapeHTML(poolKey)}">Mark pool ready</button>`;
    }

    html += `
      <div class="pool-head">
        <strong>${escapeHTML(poolTitle(poolKey))}</strong>
        <small>${escapeHTML(note)}</small>
        ${poolButton}
      </div>` + tableHTML(group);
  }
  return html;
}

function tableHTML(list) {
  let rows = "";
  for (const request of list) {
    rows += requestRow(request);
  }
  return `
    <div class="table-wrap">
      <table class="orders-table">
        <tr>
          <th>Date</th><th>Customer</th><th>Item</th><th>Details</th>
          <th>Max price</th><th>Status</th><th>Action</th>
        </tr>
        ${rows}
      </table>
    </div>`;
}

function requestRow(request) {
  const customer = request.customer;

  // Which button (if any) this row gets. These are the only moves the
  // server allows: ready -> completed, pooling -> cancelled.
  let action = "";
  if (request.status === "ready") {
    action = `<button class="btn btn--ghost" type="button" data-id="${escapeHTML(request._id)}" data-status="completed">Mark completed</button>`;
  } else if (request.status === "pooling") {
    action = `<button class="btn btn--ghost" type="button" data-id="${escapeHTML(request._id)}" data-status="cancelled">Cancel request</button>`;
  }

  // Declined rows show how far our quote is above their max (display only).
  let quoteNote = "we quoted " + money(request.quotedPrice);
  if (request.status === "declined") {
    quoteNote += " (" + money(request.quotedPrice - request.maxPrice) + " above their max)";
  }

  return `
    <tr>
      <td>${new Date(request.createdAt).toLocaleDateString("en-PH")}</td>
      <td>${escapeHTML(customer.name)}<br><small>${escapeHTML(customer.mobile)}<br>${escapeHTML(customer.email)}<br>${escapeHTML(customer.region)}</small></td>
      <td>${escapeHTML(teamName(request.team))}<br><small>${escapeHTML(request.category)}, size ${escapeHTML(request.size)} x ${escapeHTML(String(request.qty))}</small></td>
      <td>${escapeHTML(request.details || "")}</td>
      <td>${money(request.maxPrice)}<br><small>${escapeHTML(quoteNote)}</small></td>
      <td>${escapeHTML(request.status)}<br><small>${escapeHTML(request.statusNote || "")}</small></td>
      <td>${action}</td>
    </tr>`;
}

// "philadelphia-eagles" -> "Philadelphia Eagles"
function teamName(slug) {
  const words = String(slug).split("-");
  let name = "";
  for (const word of words) {
    name += word.charAt(0).toUpperCase() + word.slice(1) + " ";
  }
  return name.trim();
}

// "philadelphia-eagles|jerseys" -> "Philadelphia Eagles, jerseys"
function poolTitle(poolKey) {
  const parts = String(poolKey).split("|");
  return teamName(parts[0]) + ", " + (parts[1] || "");
}

// A button was clicked: send PATCH for one request, or for a whole pool.
async function handleClick(event) {
  const button = event.target.closest("button[data-status], button[data-pool]");
  if (!button) return;

  // Work out which requests to change and what to change them to.
  const changes = [];
  if (button.dataset.pool) {
    for (const request of currentRequests) {
      if (request.poolKey === button.dataset.pool && request.status === "ordered") {
        changes.push({ id: request._id, status: "ready" });
      }
    }
  } else {
    changes.push({ id: button.dataset.id, status: button.dataset.status });
  }

  message.textContent = "";
  button.disabled = true; // stops double clicks while we wait

  try {
    for (const change of changes) {
      await api("/api/sourcing-requests/" + encodeURIComponent(change.id), {
        method: "PATCH",
        body: { status: change.status },
      });
    }
  } catch (err) {
    message.textContent = err.error || "Something went wrong. Please try again.";
  }

  // Reload either way, so the page shows what the server really has
  // (a change moves a request between sections and changes pool counts).
  await loadSourcing();
}