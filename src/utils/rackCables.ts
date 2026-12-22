import { cableType, findPort, portTypes, type PortRef, type RackCable, type Racks } from "./rack";
import { cableRoute, routeLength, suggestLength } from "./rack3d";

export type CableRow = { id: string; label: string; type: string; from: string; to: string; /** length of the run in the scene, metres */ run: number; /** the cable to use, metres */ length: number };

const place = (r: Racks, ref: PortRef) => {
  const f = findPort(r, ref);
  return f ? `${f.rack.name} / ${f.item.name || "Unnamed"} / ${f.port.name || "port"}` : "?";
};

/** Every cable with where it goes and how long to make it. Racks are taken as standing side by side about half a metre apart. */
export function cableRows(r: Racks): CableRow[] {
  return r.cables.map((c: RackCable) => {
    const route = cableRoute(r, c);
    const run = route ? Math.round(routeLength(route) * 100) / 100 : 0;
    return { id: c.id, label: c.label, type: portTypes.find((t) => t.id === cableType(r, c))?.label ?? "", from: place(r, c.from), to: place(r, c.to), run, length: suggestLength(run) };
  });
}

/** How many of each type and length to pack. */
export function cableSummary(r: Racks): { type: string; length: number; qty: number }[] {
  const m = new Map<string, { type: string; length: number; qty: number }>();
  for (const c of cableRows(r)) {
    const k = `${c.type}|${c.length}`;
    const e = m.get(k) ?? { type: c.type, length: c.length, qty: 0 };
    e.qty++;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => a.type.localeCompare(b.type) || a.length - b.length);
}

const csvCell = (v: string | number) => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function cableCsv(r: Racks): string {
  const rows: (string | number)[][] = [["Label", "Type", "From", "To", "Run m", "Cable length m"]];
  for (const c of cableRows(r)) rows.push([c.label, c.type, c.from, c.to, c.run, c.length]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
