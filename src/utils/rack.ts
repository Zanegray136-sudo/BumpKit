import { getViewShow } from "./viewShow";

const KEY = "bumpkit.rack.v1";

export type RackKind = "audio" | "video" | "network" | "power" | "lighting" | "panel" | "other";
export const rackKinds: { id: RackKind; label: string }[] = [
  { id: "audio", label: "Audio" },
  { id: "video", label: "Video" },
  { id: "network", label: "Network" },
  { id: "power", label: "Power" },
  { id: "lighting", label: "Lighting" },
  { id: "panel", label: "Panels and shelves" },
  { id: "other", label: "Other" },
];

/** Something that can go in a rack. Watts and weight are left at 0 until someone fills them in from the maker's sheet. */
export type RackDef = { name: string; brand: string; ru: number; watts: number; kg: number; kind: RackKind; note: string };
export type RackItem = RackDef & { id: string; /** the lowest rack unit it fills, counted from the bottom (1 is the bottom) */ slot: number };
export type Rack = {
  id: string;
  name: string;
  /** height in rack units */
  ru: number;
  /** weight of the empty case or rack in kg */
  caseKg: number;
  /** most the case may weigh when full, 0 for no limit */
  maxKg: number;
  items: RackItem[];
};
export type Racks = { racks: Rack[]; /** gear the user has saved to reuse */ gear: RackDef[] };

export type RackCheck = { level: "error" | "warn" | "info"; text: string; ids: string[] };

export const rackHeights = [4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 38, 42];
export const emptyRacks = (): Racks => ({ racks: [], gear: [] });

const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.max(lo, Math.min(hi, n));
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const r1 = (n: number) => Math.round(n * 10) / 10;
const kindOf = (v: unknown): RackKind => (rackKinds.some((k) => k.id === v) ? (v as RackKind) : "other");

let counter = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function cleanDef(raw: unknown): RackDef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const name = str(o.name, 80).trim();
  if (!name) return null;
  return { name, brand: str(o.brand, 40), ru: Math.round(num(o.ru, 1, 42, 1)), watts: Math.round(num(o.watts, 0, 20000, 0)), kg: r1(num(o.kg, 0, 500, 0)), kind: kindOf(o.kind), note: str(o.note, 200) };
}

/** Reads saved racks. Anything that does not fit in its rack is dropped, so a hand-edited file cannot overlap. */
export function parseRacks(raw: unknown): Racks {
  const out = emptyRacks();
  if (!raw || typeof raw !== "object") return out;
  const o = raw as { racks?: unknown; gear?: unknown };
  if (Array.isArray(o.gear)) for (const g of o.gear.slice(0, 300)) {
    const d = cleanDef(g);
    if (d) out.gear.push(d);
  }
  if (!Array.isArray(o.racks)) return out;
  const seen = new Set<string>();
  for (const r of o.racks.slice(0, 40)) {
    if (!r || typeof r !== "object") continue;
    const p = r as Record<string, unknown>;
    let id = str(p.id, 40) || uid("r");
    while (seen.has(id)) id = uid("r");
    seen.add(id);
    const rack: Rack = { id, name: str(p.name, 60).trim() || "Rack", ru: Math.round(num(p.ru, 1, 60, 12)), caseKg: r1(num(p.caseKg, 0, 1000, 0)), maxKg: Math.round(num(p.maxKg, 0, 5000, 0)), items: [] };
    if (Array.isArray(p.items)) for (const it of p.items.slice(0, 200)) {
      const d = cleanDef(it);
      if (!d) continue;
      const slot = Math.round(num((it as Record<string, unknown>).slot, 1, 60, 1));
      let iid = str((it as Record<string, unknown>).id, 40) || uid("i");
      while (rack.items.some((x) => x.id === iid)) iid = uid("i");
      if (!fits(rack, slot, d.ru)) continue;
      rack.items.push({ ...d, id: iid, slot });
    }
    out.racks.push(rack);
  }
  return out;
}

export function loadRacks(): Racks {
  const view = getViewShow<{ racks?: unknown }>();
  if (view) return view.racks ? parseRacks(view.racks) : emptyRacks();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null) return parseRacks(JSON.parse(raw));
  } catch {
    /* start empty */
  }
  return emptyRacks();
}

export function saveRacks(r: Racks) {
  if (getViewShow()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* not saved */
  }
}

export const isRacksEmpty = (r: Racks) => r.racks.length === 0 && r.gear.length === 0;

// ---------------------------------------------------------------- racks

export function addRack(r: Racks, name = "", ru = 12): { racks: Racks; id: string } {
  const id = uid("r");
  const n = name.trim() || `Rack ${r.racks.length + 1}`;
  return { id, racks: { ...r, racks: [...r.racks, { id, name: n, ru: Math.max(1, Math.min(60, Math.round(ru))), caseKg: 0, maxKg: 0, items: [] }] } };
}

const mapRack = (r: Racks, id: string, fn: (k: Rack) => Rack): Racks => ({ ...r, racks: r.racks.map((k) => (k.id === id ? fn(k) : k)) });

/** Changes the details of a rack. A shorter rack is refused while gear sits above the new top. */
export function patchRack(r: Racks, id: string, patch: Partial<Pick<Rack, "name" | "ru" | "caseKg" | "maxKg">>): Racks {
  return mapRack(r, id, (k) => {
    const next = { ...k, ...patch };
    next.name = next.name.slice(0, 60);
    next.ru = Math.max(1, Math.min(60, Math.round(next.ru)));
    next.caseKg = Math.max(0, Math.min(1000, r1(next.caseKg)));
    next.maxKg = Math.max(0, Math.min(5000, Math.round(next.maxKg)));
    if (next.items.some((i) => i.slot + i.ru - 1 > next.ru)) return k;
    return next;
  });
}

export const removeRack = (r: Racks, id: string): Racks => ({ ...r, racks: r.racks.filter((k) => k.id !== id) });

export function duplicateRack(r: Racks, id: string): { racks: Racks; id: string } {
  const src = r.racks.find((k) => k.id === id);
  if (!src) return { racks: r, id };
  const nid = uid("r");
  const copy: Rack = { ...src, id: nid, name: `${src.name} copy`.slice(0, 60), items: src.items.map((i) => ({ ...i, id: uid("i") })) };
  return { id: nid, racks: { ...r, racks: [...r.racks, copy] } };
}

// ---------------------------------------------------------------- items

/** True when a block of `ru` units starting at `slot` is inside the rack and clear of other gear. */
export function fits(k: Rack, slot: number, ru: number, ignoreId = ""): boolean {
  if (slot < 1 || ru < 1 || slot + ru - 1 > k.ru) return false;
  return !k.items.some((i) => i.id !== ignoreId && i.slot <= slot + ru - 1 && slot <= i.slot + i.ru - 1);
}

/** The lowest slot with room for `ru` units, or 0 when there is none. */
export function firstFreeSlot(k: Rack, ru: number): number {
  for (let s = 1; s + ru - 1 <= k.ru; s++) if (fits(k, s, ru)) return s;
  return 0;
}

export const freeUnits = (k: Rack) => k.ru - k.items.reduce((a, i) => a + i.ru, 0);

/** Puts gear in a rack, at the slot asked for or the lowest gap that fits. The id is empty when there was no room. */
export function addItem(r: Racks, rackId: string, def: RackDef, slot = 0): { racks: Racks; id: string } {
  const k = r.racks.find((x) => x.id === rackId);
  const d = cleanDef(def);
  if (!k || !d) return { racks: r, id: "" };
  const at = slot > 0 && fits(k, slot, d.ru) ? slot : firstFreeSlot(k, d.ru);
  if (!at) return { racks: r, id: "" };
  const id = uid("i");
  return { id, racks: mapRack(r, rackId, (x) => ({ ...x, items: [...x.items, { ...d, id, slot: at }] })) };
}

/** Changes an item. A new height or slot that would overlap or run off the rack is ignored. */
export function patchItem(r: Racks, rackId: string, id: string, patch: Partial<RackDef> & { slot?: number }): Racks {
  return mapRack(r, rackId, (k) => {
    const cur = k.items.find((i) => i.id === id);
    if (!cur) return k;
    const merged = { ...cur, ...patch };
    const d = cleanDef({ ...merged, name: merged.name.trim() ? merged.name : "x" });
    if (!d) return k;
    const slot = Math.round(patch.slot ?? cur.slot);
    const ok = fits(k, slot, d.ru, id);
    return { ...k, items: k.items.map((i) => (i.id === id ? { ...i, ...d, name: merged.name.slice(0, 80), ru: ok ? d.ru : cur.ru, slot: ok ? slot : cur.slot } : i)) };
  });
}

export const moveItem = (r: Racks, rackId: string, id: string, slot: number): Racks => {
  const k = r.racks.find((x) => x.id === rackId);
  const it = k?.items.find((i) => i.id === id);
  if (!k || !it || !fits(k, Math.round(slot), it.ru, id)) return r;
  return mapRack(r, rackId, (x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, slot: Math.round(slot) } : i)) }));
};

/** One unit up (dir 1) or down (dir -1). Gear that is touching the neighbour swaps places with it. */
export function nudgeItem(r: Racks, rackId: string, id: string, dir: 1 | -1): Racks {
  const k = r.racks.find((x) => x.id === rackId);
  const it = k?.items.find((i) => i.id === id);
  if (!k || !it) return r;
  if (fits(k, it.slot + dir, it.ru, id)) return moveItem(r, rackId, id, it.slot + dir);
  const nb = k.items.find((i) => i.id !== id && (dir === 1 ? i.slot === it.slot + it.ru : i.slot + i.ru === it.slot));
  if (!nb) return r;
  const low = dir === 1 ? it : nb;
  const high = dir === 1 ? nb : it;
  return mapRack(r, rackId, (x) => ({
    ...x,
    items: x.items.map((i) => (i.id === high.id ? { ...i, slot: low.slot } : i.id === low.id ? { ...i, slot: low.slot + high.ru } : i)),
  }));
}

export const removeItem = (r: Racks, rackId: string, ids: string[]): Racks => mapRack(r, rackId, (k) => ({ ...k, items: k.items.filter((i) => !ids.includes(i.id)) }));

export function duplicateItem(r: Racks, rackId: string, id: string): { racks: Racks; id: string } {
  const it = r.racks.find((k) => k.id === rackId)?.items.find((i) => i.id === id);
  if (!it) return { racks: r, id: "" };
  return addItem(r, rackId, it, it.slot + it.ru);
}

/** Slides everything down so there are no gaps, keeping the order. */
export function packRack(r: Racks, rackId: string): Racks {
  return mapRack(r, rackId, (k) => {
    let s = 1;
    const items = [...k.items].sort((a, b) => a.slot - b.slot).map((i) => {
      const n = { ...i, slot: s };
      s += i.ru;
      return n;
    });
    return { ...k, items };
  });
}

/** Stacks the gear from the bottom with the heaviest lowest. Gear with no weight listed goes above the rest. */
export function heavyToBottom(r: Racks, rackId: string): Racks {
  return mapRack(r, rackId, (k) => {
    let s = 1;
    const items = [...k.items].sort((a, b) => (b.kg || -1) - (a.kg || -1) || a.slot - b.slot).map((i) => {
      const n = { ...i, slot: s };
      s += i.ru;
      return n;
    });
    return { ...k, items };
  });
}

export const itemsTopDown = (k: Rack) => [...k.items].sort((a, b) => b.slot - a.slot);

/** Fills every open unit with blanking panels, using the tallest panel that fits each gap. */
export function addBlanks(r: Racks, rackId: string): Racks {
  let cur = r;
  const k = r.racks.find((x) => x.id === rackId);
  if (!k) return r;
  let s = 1;
  while (s <= k.ru) {
    const live = cur.racks.find((x) => x.id === rackId)!;
    if (!fits(live, s, 1)) {
      const hit = live.items.find((i) => i.slot <= s && s <= i.slot + i.ru - 1);
      s = hit ? hit.slot + hit.ru : s + 1;
      continue;
    }
    let n = 1;
    while (n < 3 && s + n <= k.ru && fits(live, s, n + 1)) n++;
    cur = addItem(cur, rackId, { name: `Blank panel ${n}U`, brand: "", ru: n, watts: 0, kg: 0, kind: "panel", note: "" }, s).racks;
    s += n;
  }
  return cur;
}

// ---------------------------------------------------------------- totals and checks

export type RackOptions = { volts?: number; breaker?: number; load?: number };
export type RackTotals = { items: number; usedRu: number; freeRu: number; watts: number; amps: number; kg: number; gearKg: number; btu: number; unknownPower: number; unknownWeight: number };

export function rackTotals(k: Rack, o: RackOptions = {}): RackTotals {
  const volts = o.volts ?? 230;
  const equipment = k.items.filter((i) => i.kind !== "panel");
  const watts = k.items.reduce((a, i) => a + i.watts, 0);
  const gearKg = r1(k.items.reduce((a, i) => a + i.kg, 0));
  return {
    items: k.items.length,
    usedRu: k.ru - freeUnits(k),
    freeRu: freeUnits(k),
    watts,
    amps: r1(watts / volts),
    kg: r1(gearKg + k.caseKg),
    gearKg,
    btu: Math.round(watts * 3.412),
    unknownPower: equipment.filter((i) => i.watts === 0).length,
    unknownWeight: k.items.filter((i) => i.kg === 0 && i.kind !== "panel").length,
  };
}

export function rackChecks(k: Rack, o: RackOptions = {}): RackCheck[] {
  const out: RackCheck[] = [];
  const t = rackTotals(k, o);
  const breaker = o.breaker ?? 16;
  const usable = breaker * (o.load ?? 0.8);
  if (t.amps > breaker) out.push({ level: "error", text: `${k.name} draws ${t.amps} A, more than a ${breaker} A supply can give.`, ids: [] });
  else if (t.amps > usable) out.push({ level: "warn", text: `${k.name} draws ${t.amps} A, over ${Math.round((o.load ?? 0.8) * 100)}% of a ${breaker} A supply.`, ids: [] });
  if (k.maxKg > 0) {
    if (t.kg > k.maxKg) out.push({ level: "error", text: `${k.name} weighs ${t.kg} kg against a limit of ${k.maxKg} kg.`, ids: [] });
    else if (t.kg > k.maxKg * 0.8) out.push({ level: "warn", text: `${k.name} is at ${Math.round((t.kg / k.maxKg) * 100)}% of its ${k.maxKg} kg limit.`, ids: [] });
  }
  const heavy = k.items.filter((i) => i.kg >= 15 && i.slot + i.ru - 1 > k.ru * (2 / 3));
  if (heavy.length) out.push({ level: "warn", text: `${heavy.map((i) => i.name).join(", ")} ${heavy.length === 1 ? "is" : "are"} heavy and in the top third of ${k.name}. Heavy gear sits lower so the case does not tip.`, ids: heavy.map((i) => i.id) });
  const hot = k.items.filter((i) => i.watts >= 300 && fits(k, i.slot + i.ru, 1) && i.slot + i.ru <= k.ru);
  if (hot.length) out.push({ level: "info", text: `${hot.map((i) => i.name).join(", ")} ${hot.length === 1 ? "is" : "are"} drawing 300 W or more with an open unit above. That gap helps airflow.`, ids: hot.map((i) => i.id) });
  if (t.freeRu > 0 && k.items.length > 0) out.push({ level: "info", text: `${k.name} has ${t.freeRu} open unit${t.freeRu === 1 ? "" : "s"}. Blanking panels keep air moving through the gear and keep the case tidy.`, ids: [] });
  if (t.unknownPower) out.push({ level: "info", text: `${t.unknownPower} item${t.unknownPower === 1 ? " has" : "s have"} no power listed in ${k.name}, so the real draw is higher.`, ids: k.items.filter((i) => i.watts === 0 && i.kind !== "panel").map((i) => i.id) });
  return out;
}

// ---------------------------------------------------------------- lists

const csvCell = (v: string | number) => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Every rack, top to bottom, with the units each item fills. */
export function rackCsv(r: Racks): string {
  const rows: (string | number)[][] = [["Rack", "Rack unit", "Item", "Brand", "Height U", "Watts", "Weight kg", "Type", "Notes"]];
  for (const k of r.racks) {
    for (const i of itemsTopDown(k)) {
      const top = i.slot + i.ru - 1;
      rows.push([k.name, i.ru > 1 ? `${i.slot}-${top}` : i.slot, i.name, i.brand, i.ru, i.watts || "", i.kg || "", rackKinds.find((x) => x.id === i.kind)?.label ?? "", i.note]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Counts of each item across every rack, for a packing list. */
export function rackSummary(r: Racks): { name: string; brand: string; ru: number; qty: number; watts: number; kg: number }[] {
  const m = new Map<string, { name: string; brand: string; ru: number; qty: number; watts: number; kg: number }>();
  for (const k of r.racks) for (const i of k.items) {
    const key = `${i.brand}|${i.name}|${i.ru}`;
    const e = m.get(key) ?? { name: i.name, brand: i.brand, ru: i.ru, qty: 0, watts: 0, kg: 0 };
    e.qty++;
    e.watts += i.watts;
    e.kg = r1(e.kg + i.kg);
    m.set(key, e);
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- the starting library

const g = (name: string, ru: number, kind: RackKind, note = ""): RackDef => ({ name, brand: "", ru, watts: 0, kg: 0, kind, note });

/** Plain gear by type and height. Watts and weight start empty: fill them in from the maker's sheet for the gear you have. */
export const rackLibrary: RackDef[] = [
  g("Blank panel 1U", 1, "panel"),
  g("Blank panel 2U", 2, "panel"),
  g("Blank panel 3U", 3, "panel"),
  g("Vented panel 1U", 1, "panel"),
  g("Shelf 1U", 1, "panel"),
  g("Shelf 2U", 2, "panel"),
  g("Drawer 2U", 2, "panel"),
  g("Rack monitor and keyboard 1U", 1, "other"),
  g("UPS 2U", 2, "power"),
  g("UPS 3U", 3, "power"),
  g("Rack power distribution 1U", 1, "power"),
  g("Power sequencer 1U", 1, "power"),
  g("Power conditioner 1U", 1, "power"),
  g("Network switch 1U", 1, "network"),
  g("Network switch 2U", 2, "network"),
  g("Patch panel 1U", 1, "network"),
  g("Router and firewall 1U", 1, "network"),
  g("Fibre media converter 1U", 1, "network"),
  g("Digital stage box 2U", 2, "audio"),
  g("Audio interface 1U", 1, "audio"),
  g("Audio DSP 1U", 1, "audio"),
  g("Wireless mic receivers 1U", 1, "audio"),
  g("In-ear monitor transmitters 1U", 1, "audio"),
  g("Antenna distribution 1U", 1, "audio"),
  g("Power amplifier 2U", 2, "audio"),
  g("Power amplifier 3U", 3, "audio"),
  g("Compressor or EQ 1U", 1, "audio"),
  g("Video switcher 2U", 2, "video"),
  g("Video processor 2U", 2, "video"),
  g("Scaler or converter 1U", 1, "video"),
  g("SDI router 1U", 1, "video"),
  g("Distribution amplifier 1U", 1, "video"),
  g("Signal extender 1U", 1, "video"),
  g("Media server 2U", 2, "video"),
  g("Media server 4U", 4, "video"),
  g("Lighting console node 1U", 1, "lighting"),
  g("DMX splitter 1U", 1, "lighting"),
  g("Art-Net or sACN node 1U", 1, "lighting"),
  g("Dimmer pack 3U", 3, "lighting"),
  g("Show computer 2U", 2, "other"),
  g("Show computer 4U", 4, "other"),
];
