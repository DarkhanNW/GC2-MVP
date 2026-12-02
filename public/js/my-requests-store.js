/* Sourcing request ids this browser has submitted, so a customer can find
   their status pages again. Only ids are stored: the request itself always
   comes from the server. Newest first, no duplicates, at most MAX_SAVED.
   Storage can be blocked (private mode, full quota), so every access is in
   try/catch and failures fall back to "nothing saved". */

export const REQUESTS_KEY = "100y-sourcing-requests";
export const MAX_SAVED = 20;

function cleanId(id) {
  if (typeof id !== "string") return "";
  const trimmed = id.trim();
  return trimmed.length > 0 && trimmed.length <= 64 ? trimmed : "";
}

export function getSavedRequestIds() {
  try {
    const raw = localStorage.getItem(REQUESTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    const ids = [];
    for (const value of parsed) {
      const id = cleanId(value);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids.slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

function writeIds(ids) {
  try {
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

/* Put an id at the front of the list. Returns false if it could not be saved. */
export function saveRequestId(id) {
  const clean = cleanId(id);
  if (!clean) return false;
  const ids = getSavedRequestIds().filter((saved) => saved !== clean);
  ids.unshift(clean);
  return writeIds(ids.slice(0, MAX_SAVED));
}

export function removeRequestId(id) {
  const clean = cleanId(id);
  if (!clean) return false;
  return writeIds(getSavedRequestIds().filter((saved) => saved !== clean));
}
