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

export type PortType = "xlr" | "ethernet" | "sdi" | "hdmi" | "displayport" | "fibre" | "dmx" | "speakon" | "powercon" | "iec" | "jack" | "usb" | "other";
export const portTypes: { id: PortType; label: string; colour: string }[] = [
  { id: "xlr", label: "XLR", colour: "#f59e0b" },
  { id: "ethernet", label: "Ethernet / etherCON", colour: "#22c55e" },
  { id: "sdi", label: "SDI / BNC", colour: "#38bdf8" },
  { id: "hdmi", label: "HDMI", colour: "#a78bfa" },
  { id: "displayport", label: "DisplayPort", colour: "#c084fc" },
  { id: "fibre", label: "Fibre", colour: "#facc15" },
  { id: "dmx", label: "DMX (5-pin)", colour: "#f472b6" },
  { id: "speakon", label: "speakON", colour: "#fb7185" },
  { id: "powercon", label: "powerCON", colour: "#60a5fa" },
  { id: "iec", label: "IEC power", colour: "#94a3b8" },
  { id: "jack", label: "Jack / TRS", colour: "#2dd4bf" },
  { id: "usb", label: "USB", colour: "#fb923c" },
  { id: "other", label: "Other", colour: "#e4e4e7" },
];
export type PortDir = "in" | "out" | "io";
export type Port = { id: string; name: string; type: PortType; dir: PortDir; face: "front" | "rear"; /** a patch panel jack: the id of the connector on the other face that it passes straight through to */ through?: string; /** what the jack is used for, such as "Kick in" */ label?: string };
export type PortRef = { rack: string; item: string; port: string };
export type RackCable = { id: string; from: PortRef; to: PortRef; label: string };

/** Something that can go in a rack. Watts and weight are left at 0 until someone fills them in from the maker's sheet. */
export type RackDef = { name: string; brand: string; ru: number; watts: number; kg: number; kind: RackKind; note: string; /** connectors on the front or back, for patch cables */ ports?: Port[]; /** where the figures came from, for gear in the built-in library */ source?: string; /** half the width of the rack, so two can sit side by side */ half?: boolean };
export type RackItem = RackDef & { ports: Port[]; id: string; /** the lowest rack unit it fills, counted from the bottom (1 is the bottom) */ slot: number; /** which half of the rack a half-width item sits in */ side?: "L" | "R" };
export type Side = "F" | "L" | "R";
/** Full for ordinary gear, left or right for half-width gear. */
export const sideOf = (i: { half?: boolean; side?: "L" | "R" }): Side => (i.half ? i.side ?? "L" : "F");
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
export type Racks = { racks: Rack[]; /** gear the user has saved to reuse */ gear: RackDef[]; cables: RackCable[] };

export type RackCheck = { level: "error" | "warn" | "info"; text: string; ids: string[] };

export const rackHeights = [4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 38, 42];
export const emptyRacks = (): Racks => ({ racks: [], gear: [], cables: [] });

const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.max(lo, Math.min(hi, n));
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const r1 = (n: number) => Math.round(n * 10) / 10;
const typeOf = (v: unknown): PortType => (portTypes.some((t) => t.id === v) ? (v as PortType) : "other");
const kindOf = (v: unknown): RackKind => (rackKinds.some((k) => k.id === v) ? (v as RackKind) : "other");

let counter = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

type CleanDef = RackDef & { ports: Port[] };
function cleanDef(raw: unknown): CleanDef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const name = str(o.name, 80).trim();
  if (!name) return null;
  const ports: Port[] = [];
  if (Array.isArray(o.ports)) for (const p of o.ports.slice(0, 128)) {
    if (!p || typeof p !== "object") continue;
    const q = p as Record<string, unknown>;
    let id = str(q.id, 40) || uid("p");
    while (ports.some((x) => x.id === id)) id = uid("p");
    const label = str(q.label, 30);
    ports.push({ id, name: str(q.name, 30), type: typeOf(q.type), dir: q.dir === "in" || q.dir === "out" ? q.dir : "io", face: q.face === "front" ? "front" : "rear", ...(typeof q.through === "string" && q.through ? { through: str(q.through, 40) } : {}), ...(label ? { label } : {}) });
  }
  // A through link only counts when both jacks point at each other.
  for (const p of ports) {
    if (!p.through) continue;
    const o = ports.find((x) => x.id === p.through);
    if (!o || o.through !== p.id || o.face === p.face) delete p.through;
  }
  const source = str(o.source, 300);
  return { name, ...(o.half === true ? { half: true } : {}), brand: str(o.brand, 40), ru: Math.round(num(o.ru, 1, 42, 1)), watts: Math.round(num(o.watts, 0, 20000, 0)), kg: r1(num(o.kg, 0, 500, 0)), kind: kindOf(o.kind), note: str(o.note, 300), ports, ...(source ? { source } : {}) };
}

/** Reads saved racks. Anything that does not fit in its rack is dropped, so a hand-edited file cannot overlap. */
export function parseRacks(raw: unknown): Racks {
  const out = emptyRacks();
  if (!raw || typeof raw !== "object") return out;
  const o = raw as { racks?: unknown; gear?: unknown; cables?: unknown };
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
      const sd = (it as Record<string, unknown>).side === "R" ? "R" : "L";
      if (!fits(rack, slot, d.ru, "", d.half ? sd : "F")) continue;
      rack.items.push({ ...d, id: iid, slot, ...(d.half ? { side: sd as "L" | "R" } : {}) });
    }
    out.racks.push(rack);
  }
  if (Array.isArray(o.cables)) {
    const ref = (v: unknown): PortRef | null => {
      if (!v || typeof v !== "object") return null;
      const q = v as Record<string, unknown>;
      return { rack: str(q.rack, 40), item: str(q.item, 40), port: str(q.port, 40) };
    };
    for (const c of o.cables.slice(0, 2000)) {
      if (!c || typeof c !== "object") continue;
      const q = c as Record<string, unknown>;
      const from = ref(q.from);
      const to = ref(q.to);
      if (!from || !to) continue;
      out.cables.push({ id: str(q.id, 40) || uid("c"), from, to, label: str(q.label, 40) });
    }
    out.cables = pruneCables(out).cables;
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

export const isRacksEmpty = (r: Racks) => r.racks.length === 0 && r.gear.length === 0 && r.cables.length === 0;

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

export const removeRack = (r: Racks, id: string): Racks => pruneCables({ ...r, racks: r.racks.filter((k) => k.id !== id) });

export function duplicateRack(r: Racks, id: string): { racks: Racks; id: string } {
  const src = r.racks.find((k) => k.id === id);
  if (!src) return { racks: r, id };
  const nid = uid("r");
  const copy: Rack = { ...src, id: nid, name: `${src.name} copy`.slice(0, 60), items: src.items.map((i) => ({ ...i, id: uid("i") })) };
  return { id: nid, racks: { ...r, racks: [...r.racks, copy] } };
}

// ---------------------------------------------------------------- items

/** True when a block of `ru` units starting at `slot` is inside the rack and clear of other gear. */
export function fits(k: Rack, slot: number, ru: number, ignoreId = "", side: Side = "F"): boolean {
  if (slot < 1 || ru < 1 || slot + ru - 1 > k.ru) return false;
  return !k.items.some((i) => {
    if (i.id === ignoreId) return false;
    const o = sideOf(i);
    const across = side === "F" || o === "F" || o === side;
    return across && i.slot <= slot + ru - 1 && slot <= i.slot + i.ru - 1;
  });
}

/** The lowest spot with room, trying the left half before the right for half-width gear. Null when there is none. */
export function firstFreeSpot(k: Rack, ru: number, half = false): { slot: number; side: Side } | null {
  for (let s = 1; s + ru - 1 <= k.ru; s++) {
    if (!half) {
      if (fits(k, s, ru)) return { slot: s, side: "F" };
    } else {
      if (fits(k, s, ru, "", "L")) return { slot: s, side: "L" };
      if (fits(k, s, ru, "", "R")) return { slot: s, side: "R" };
    }
  }
  return null;
}

/** The lowest slot with room for `ru` units, or 0 when there is none. */
export function firstFreeSlot(k: Rack, ru: number): number {
  for (let s = 1; s + ru - 1 <= k.ru; s++) if (fits(k, s, ru)) return s;
  return 0;
}

/** Open rack units. Half-width gear counts as half a unit per unit of height. */
export const freeUnits = (k: Rack) => k.ru - k.items.reduce((a, i) => a + i.ru * (i.half ? 0.5 : 1), 0);

/** Puts gear in a rack, at the slot asked for or the lowest gap that fits. The id is empty when there was no room. */
export function addItem(r: Racks, rackId: string, def: RackDef, slot = 0, side?: "L" | "R"): { racks: Racks; id: string } {
  const k = r.racks.find((x) => x.id === rackId);
  const d = cleanDef(def);
  if (!k || !d) return { racks: r, id: "" };
  const half = d.half === true;
  const tries: Side[] = half ? (side ? [side, side === "L" ? "R" : "L"] : ["L", "R"]) : ["F"];
  let at: { slot: number; side: Side } | null = null;
  if (slot > 0) {
    const sd = tries.find((t) => fits(k, slot, d.ru, "", t));
    if (sd) at = { slot, side: sd };
  }
  if (!at) at = firstFreeSpot(k, d.ru, half);
  if (!at) return { racks: r, id: "" };
  const id = uid("i");
  const placed = at;
  return { id, racks: mapRack(r, rackId, (x) => ({ ...x, items: [...x.items, { ...d, id, slot: placed.slot, ...(half ? { side: placed.side as "L" | "R" } : {}) }] })) };
}

/** Changes an item. A new height or slot that would overlap or run off the rack is ignored. */
export function patchItem(r: Racks, rackId: string, id: string, patch: Partial<RackDef> & { slot?: number; side?: "L" | "R" }): Racks {
  return mapRack(r, rackId, (k) => {
    const cur = k.items.find((i) => i.id === id);
    if (!cur) return k;
    const merged = { ...cur, ...patch };
    const d = cleanDef({ ...merged, name: merged.name.trim() ? merged.name : "x" });
    if (!d) return k;
    const slot = Math.round(patch.slot ?? cur.slot);
    const side: Side = d.half ? (patch as { side?: "L" | "R" }).side ?? cur.side ?? "L" : "F";
    const ok = fits(k, slot, d.ru, id, side);
    const keep = { ru: cur.ru, slot: cur.slot };
    return {
      ...k,
      items: k.items.map((i) => {
        if (i.id !== id) return i;
        const { side: _drop, half: _h, ...rest } = { ...cur, ...d } as RackItem;
        void _drop;
        void _h;
        const half = ok ? d.half === true : cur.half === true;
        const sd = ok ? side : sideOf(cur);
        return { ...rest, name: merged.name.slice(0, 80), ...(ok ? { ru: d.ru, slot } : keep), ...(half ? { half: true, side: sd as "L" | "R" } : {}) };
      }),
    };
  });
}

export const moveItem = (r: Racks, rackId: string, id: string, slot: number, side?: "L" | "R"): Racks => {
  const k = r.racks.find((x) => x.id === rackId);
  const it = k?.items.find((i) => i.id === id);
  if (!k || !it) return r;
  const to: Side = it.half ? side ?? sideOf(it) : "F";
  if (!fits(k, Math.round(slot), it.ru, id, to)) return r;
  return mapRack(r, rackId, (x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, slot: Math.round(slot), ...(it.half ? { side: to as "L" | "R" } : {}) } : i)) }));
};

/** One unit up (dir 1) or down (dir -1). Gear that is touching the neighbour swaps places with it. */
export function nudgeItem(r: Racks, rackId: string, id: string, dir: 1 | -1): Racks {
  const k = r.racks.find((x) => x.id === rackId);
  const it = k?.items.find((i) => i.id === id);
  if (!k || !it) return r;
  if (fits(k, it.slot + dir, it.ru, id, sideOf(it))) return moveItem(r, rackId, id, it.slot + dir);
  // Only gear in the same column swaps, so a swap cannot land on something beside it.
  const nb = k.items.find((i) => i.id !== id && sideOf(i) === sideOf(it) && (dir === 1 ? i.slot === it.slot + it.ru : i.slot + i.ru === it.slot));
  if (!nb) return r;
  const low = dir === 1 ? it : nb;
  const high = dir === 1 ? nb : it;
  return mapRack(r, rackId, (x) => ({
    ...x,
    items: x.items.map((i) => (i.id === high.id ? { ...i, slot: low.slot } : i.id === low.id ? { ...i, slot: low.slot + high.ru } : i)),
  }));
}

export const removeItem = (r: Racks, rackId: string, ids: string[]): Racks => pruneCables(mapRack(r, rackId, (k) => ({ ...k, items: k.items.filter((i) => !ids.includes(i.id)) })));

export function duplicateItem(r: Racks, rackId: string, id: string): { racks: Racks; id: string } {
  const it = r.racks.find((k) => k.id === rackId)?.items.find((i) => i.id === id);
  if (!it) return { racks: r, id: "" };
  // Half-width gear goes beside the original when that half is free.
  return it.half ? addItem(r, rackId, it, it.slot, sideOf(it) === "L" ? "R" : "L") : addItem(r, rackId, it, it.slot + it.ru);
}

/** Lowest free spot for each item in order, tracking how high the left and right halves of the rack are filled. */
function stack(items: RackItem[]): RackItem[] {
  let left = 1;
  let right = 1;
  return items.map((i) => {
    const sd = sideOf(i);
    const s = sd === "F" ? Math.max(left, right) : sd === "L" ? left : right;
    if (sd !== "R") left = s + i.ru;
    if (sd !== "L") right = s + i.ru;
    return { ...i, slot: s };
  });
}

/** Slides everything down so there are no gaps, keeping the order. */
export function packRack(r: Racks, rackId: string): Racks {
  return mapRack(r, rackId, (k) => ({ ...k, items: stack([...k.items].sort((a, b) => a.slot - b.slot)) }));
}

/** Stacks the gear from the bottom with the heaviest lowest. Gear with no weight listed goes above the rest. */
export function heavyToBottom(r: Racks, rackId: string): Racks {
  return mapRack(r, rackId, (k) => ({ ...k, items: stack([...k.items].sort((a, b) => (b.kg || -1) - (a.kg || -1) || a.slot - b.slot)) }));
}

export const itemsTopDown = (k: Rack) => [...k.items].sort((a, b) => b.slot - a.slot);

/** Fills every open unit with blanking panels, using the tallest panel that fits each gap. Half-width gaps get half-width panels. */
export function addBlanks(r: Racks, rackId: string): Racks {
  let cur = r;
  const k = r.racks.find((x) => x.id === rackId);
  if (!k) return r;
  const grab = (): Rack => cur.racks.find((x) => x.id === rackId)!;
  let s = 1;
  while (s <= k.ru) {
    if (fits(grab(), s, 1)) {
      let n = 1;
      while (n < 3 && s + n <= k.ru && fits(grab(), s, n + 1)) n++;
      cur = addItem(cur, rackId, { name: `Blank panel ${n}U`, brand: "", ru: n, watts: 0, kg: 0, kind: "panel", note: "" }, s).racks;
      s += n;
      continue;
    }
    for (const sd of ["L", "R"] as const) {
      if (!fits(grab(), s, 1, "", sd)) continue;
      let n = 1;
      while (n < 3 && s + n <= k.ru && fits(grab(), s, n + 1, "", sd)) n++;
      cur = addItem(cur, rackId, { name: `Blank panel ${n}U half`, brand: "", ru: n, watts: 0, kg: 0, kind: "panel", note: "", half: true }, s, sd).racks;
    }
    s++;
  }
  return cur;
}

// ---------------------------------------------------------------- ports and cables

export function findPort(r: Racks, ref: PortRef): { rack: Rack; item: RackItem; port: Port } | null {
  const rack = r.racks.find((k) => k.id === ref.rack);
  const item = rack?.items.find((i) => i.id === ref.item);
  const port = item?.ports.find((p) => p.id === ref.port);
  return rack && item && port ? { rack, item, port } : null;
}

const sameRef = (a: PortRef, b: PortRef) => a.rack === b.rack && a.item === b.item && a.port === b.port;
export const cableOn = (r: Racks, ref: PortRef) => r.cables.find((c) => sameRef(c.from, ref) || sameRef(c.to, ref));

/** Drops cables whose ends are gone. */
export function pruneCables(r: Racks): Racks {
  const keep = r.cables.filter((c) => findPort(r, c.from) && findPort(r, c.to));
  return keep.length === r.cables.length ? r : { ...r, cables: keep };
}

export const compatible = (a: PortType, b: PortType) => a === b || a === "other" || b === "other";

/** What the cable is: the type of its ends, or of the one that is not "other". */
export function cableType(r: Racks, c: RackCable): PortType {
  const a = findPort(r, c.from)?.port.type ?? "other";
  const b = findPort(r, c.to)?.port.type ?? "other";
  return a === "other" ? b : a;
}

export type PortSpec = { type: PortType; dir: PortDir; face: "front" | "rear"; count: number; prefix: string };

/** Adds a run of numbered connectors to an item, counting on from any it already has with the same name. */
export function addPorts(r: Racks, rackId: string, itemId: string, spec: PortSpec): Racks {
  return mapRack(r, rackId, (k) => ({
    ...k,
    items: k.items.map((i) => {
      if (i.id !== itemId) return i;
      const prefix = spec.prefix.trim().slice(0, 20);
      const have = i.ports.filter((p) => (prefix ? p.name.startsWith(`${prefix} `) : /^\d+$/.test(p.name))).length;
      const n = Math.max(0, Math.min(128 - i.ports.length, Math.round(spec.count)));
      const add: Port[] = Array.from({ length: n }, (_, x) => ({ id: uid("p"), name: `${prefix ? `${prefix} ` : ""}${have + x + 1}`, type: spec.type, dir: spec.dir, face: spec.face }));
      return { ...i, ports: [...i.ports, ...add] };
    }),
  }));
}

export function patchPort(r: Racks, rackId: string, itemId: string, portId: string, patch: Partial<Pick<Port, "name" | "type" | "dir" | "face" | "label">>): Racks {
  return mapRack(r, rackId, (k) => ({
    ...k,
    items: k.items.map((i) => {
      if (i.id !== itemId) return i;
      const cur = i.ports.find((p) => p.id === portId);
      return {
        ...i,
        ports: i.ports.map((p) => {
          // A patch panel jack and the one behind it share a label and a type, so the panel always reads the same from both sides.
          const twin = cur?.through === p.id;
          if (p.id !== portId && !twin) return p;
          const next = { ...p, ...(p.id === portId ? { name: (patch.name ?? p.name).slice(0, 30), dir: patch.dir ?? p.dir, face: patch.face ?? p.face } : {}), type: typeOf(patch.type ?? p.type) } as Port;
          if (patch.label !== undefined) {
            const l = patch.label.slice(0, 30);
            if (l) next.label = l;
            else delete next.label;
          }
          return next;
        }),
      };
    }),
  }));
}

export const removePorts = (r: Racks, rackId: string, itemId: string, portIds: string[]): Racks =>
  pruneCables(
    mapRack(r, rackId, (k) => ({
      ...k,
      items: k.items.map((i) => {
        if (i.id !== itemId) return i;
        // Taking out one side of a patch panel jack takes out the other.
        const gone = new Set(portIds);
        for (const p of i.ports) if (gone.has(p.id) && p.through) gone.add(p.through);
        return { ...i, ports: i.ports.filter((p) => !gone.has(p.id)) };
      }),
    }))
  );

/** A patch panel: every jack has a front and a back connector joined straight through. Name each jack once and it reads the same from both sides. */
export function patchPanelDef(type: PortType, count: number, name = ""): RackDef {
  const n = Math.max(1, Math.min(64, Math.round(count)));
  const ru = Math.max(1, Math.ceil(n / 24));
  const label = portTypes.find((t) => t.id === type)?.label.split(" ")[0] ?? "";
  const ports: Port[] = [];
  for (let x = 1; x <= n; x++) {
    ports.push({ id: `f${x}`, name: String(x), type, dir: "io", face: "front", through: `r${x}` });
    ports.push({ id: `r${x}`, name: String(x), type, dir: "io", face: "rear", through: `f${x}` });
  }
  return { name: name || `Patch panel ${n} ${label}`, brand: "", ru, watts: 0, kg: 0, kind: "panel", note: `Generic labelled patch panel, ${n} jacks, ${ru}U. Each jack passes straight through from front to back.`, ports };
}

/** Joins two free connectors of the same type. `error` says why not when the id is empty. */
export function connect(r: Racks, a: PortRef, b: PortRef): { racks: Racks; id: string; error: string } {
  const pa = findPort(r, a);
  const pb = findPort(r, b);
  const fail = (error: string) => ({ racks: r, id: "", error });
  if (!pa || !pb) return fail("One of those connectors is gone.");
  if (sameRef(a, b)) return fail("A cable needs two different connectors.");
  if (!compatible(pa.port.type, pb.port.type)) return fail(`${portTypes.find((t) => t.id === pa.port.type)?.label} will not join ${portTypes.find((t) => t.id === pb.port.type)?.label}.`);
  if (cableOn(r, a) || cableOn(r, b)) return fail("One of those connectors already has a cable. Remove it first.");
  const id = uid("c");
  const label = `C${r.cables.length + 1}`;
  return { id, error: "", racks: { ...r, cables: [...r.cables, { id, from: a, to: b, label }] } };
}

export const disconnect = (r: Racks, cableId: string): Racks => ({ ...r, cables: r.cables.filter((c) => c.id !== cableId) });
export const patchCable = (r: Racks, cableId: string, label: string): Racks => ({ ...r, cables: r.cables.map((c) => (c.id === cableId ? { ...c, label: label.slice(0, 40) } : c)) });

/** Numbers every cable C1, C2 and so on, in the order they were made. */
export const renumberCables = (r: Racks): Racks => ({ ...r, cables: r.cables.map((c, n) => ({ ...c, label: `C${n + 1}` })) });

export function cableChecks(r: Racks): RackCheck[] {
  const out: RackCheck[] = [];
  const name = (ref: PortRef) => {
    const f = findPort(r, ref);
    return f ? `${f.item.name || "Unnamed"} ${f.port.name || "port"}` : "?";
  };
  for (const c of r.cables) {
    const a = findPort(r, c.from);
    const b = findPort(r, c.to);
    if (!a || !b) continue;
    if (!compatible(a.port.type, b.port.type)) out.push({ level: "error", text: `${c.label || "A cable"} joins ${name(c.from)} to ${name(c.to)}, which are different connector types.`, ids: [a.item.id] });
    else if (a.port.dir !== "io" && a.port.dir === b.port.dir) out.push({ level: "warn", text: `${c.label || "A cable"} joins two ${a.port.dir === "in" ? "inputs" : "outputs"}: ${name(c.from)} and ${name(c.to)}.`, ids: [a.item.id] });
  }
  return out;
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
  const hot = k.items.filter((i) => i.watts >= 300 && fits(k, i.slot + i.ru, 1, "", sideOf(i)) && i.slot + i.ru <= k.ru);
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
      rows.push([k.name, `${i.ru > 1 ? `${i.slot}-${top}` : i.slot}${i.half ? (sideOf(i) === "L" ? " left" : " right") : ""}`, i.name, i.brand, i.ru, i.watts || "", i.kg || "", rackKinds.find((x) => x.id === i.kind)?.label ?? "", i.note]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Counts of each item across every rack, for a packing list. */
export function rackSummary(r: Racks): { name: string; brand: string; ru: number; qty: number; watts: number; kg: number }[] {
  const m = new Map<string, { name: string; brand: string; ru: number; qty: number; watts: number; kg: number }>();
  for (const k of r.racks) for (const i of k.items) {
    const key = `${i.brand}|${i.name}|${i.ru}|${i.half ? "h" : ""}`;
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
  patchPanelDef("xlr", 24),
  patchPanelDef("xlr", 48),
  patchPanelDef("ethernet", 24),
  patchPanelDef("ethernet", 48),
  patchPanelDef("sdi", 16),
  patchPanelDef("dmx", 24),
  patchPanelDef("speakon", 8),
  g("Blank panel 1U", 1, "panel"),
  g("Blank panel 2U", 2, "panel"),
  g("Blank panel 3U", 3, "panel"),
  { ...g("Blank panel 1U half", 1, "panel", "Half the width of the rack."), half: true },
  { ...g("Blank panel 2U half", 2, "panel", "Half the width of the rack."), half: true },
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
  { ...g("Patch panel 1U", 1, "network"), ports: Array.from({ length: 24 }, (_, n) => ({ id: `pp${n + 1}`, name: `${n + 1}`, type: "ethernet" as PortType, dir: "io" as PortDir, face: "front" as const })) },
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
