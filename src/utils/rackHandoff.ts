/** Lets any page ask the rack builder to add gear (search results, examples). */
const KEY = "bumpkit-rack-pending";
export const RACK_PENDING_EVENT = "bumpkit-rack-pending";

export const gearKey = (d: { brand: string; name: string }) => `${d.brand} ${d.name}`.trim();

export function queueGear(keys: string[]) {
  try {
    const cur: string[] = JSON.parse(localStorage.getItem(KEY) || "[]");
    localStorage.setItem(KEY, JSON.stringify([...cur, ...keys]));
  } catch {
    /* nothing queued */
  }
  window.dispatchEvent(new Event(RACK_PENDING_EVENT));
}

/** Reads and clears what was queued. */
export function takeQueued(): string[] {
  try {
    const cur = JSON.parse(localStorage.getItem(KEY) || "[]");
    localStorage.removeItem(KEY);
    return Array.isArray(cur) ? cur.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Asks the search box to open (the hub's Search button). */
export const OPEN_SEARCH_EVENT = "bumpkit-search-open";

/** A queue entry that starts a new rack; the gear queued after it goes into that rack. */
export const newRackKey = (name: string, ru: number) => `#rack|${name}|${ru}`;
