import { findPort, portTypes, type PortRef, type RackCable, type Racks } from "./rack";

export type Flow = {
  n: number;
  type: string;
  /** where the signal starts and ends, as rack / item / connector */
  from: string;
  to: string;
  /** the patch panel jacks it passes through, in order */
  via: string[];
  /** the cables it travels along, in order */
  cables: string[];
  /** anything worth a second look */
  note: string;
};

export type PanelRow = { rack: string; panel: string; jack: string; label: string; front: string; rear: string };

const same = (a: PortRef, b: PortRef) => a.rack === b.rack && a.item === b.item && a.port === b.port;

/** How a connector reads in a list: its number, and its label when it has one. */
function describe(r: Racks, ref: PortRef, withPlace = true): string {
  const f = findPort(r, ref);
  if (!f) return "?";
  const jack = f.port.label ? `${f.port.name || "port"} "${f.port.label}"` : f.port.name || "port";
  return withPlace ? `${f.rack.name} / ${f.item.name || "Unnamed"} / ${jack}` : jack;
}

function twinOf(r: Racks, ref: PortRef): PortRef | null {
  const f = findPort(r, ref);
  if (!f?.port.through) return null;
  const o = f.item.ports.find((p) => p.id === f.port.through);
  return o ? { rack: ref.rack, item: ref.item, port: o.id } : null;
}

/**
 * Follows every cable from one end to the other, straight through any patch panels on the way.
 * Each run is listed once, starting at the output end when the directions say which that is.
 */
export function signalFlows(r: Racks): Flow[] {
  const seen = new Set<string>();
  const cableAt = (ref: PortRef) => r.cables.find((c) => same(c.from, ref) || same(c.to, ref));
  const farEnd = (c: RackCable, from: PortRef) => (same(c.from, from) ? c.to : c.from);

  // Walks away from `start` along `first`, crossing panels, and returns the connectors it meets.
  const walk = (start: PortRef, first: RackCable): PortRef[] => {
    const out: PortRef[] = [];
    let c: RackCable | undefined = first;
    let from = start;
    while (c) {
      seen.add(c.id);
      const cur = farEnd(c, from);
      out.push(cur);
      const t = twinOf(r, cur);
      if (!t) break;
      out.push(t);
      const next = cableAt(t);
      if (!next || seen.has(next.id)) break;
      c = next;
      from = t;
    }
    return out;
  };

  const flows: Flow[] = [];
  for (const c0 of r.cables) {
    if (seen.has(c0.id)) continue;
    seen.add(c0.id);
    const ahead = walk(c0.from, c0);
    const behind = walk(c0.to, c0);
    let run = [...behind.reverse(), ...ahead];
    const dirOf = (ref: PortRef) => findPort(r, ref)?.port.dir ?? "io";
    const a = dirOf(run[0]);
    const z = dirOf(run[run.length - 1]);
    if ((a === "in" && z !== "in") || (z === "out" && a !== "out")) run = run.reverse();
    const first = run[0];
    const last = run[run.length - 1];

    const via: string[] = [];
    const cables: string[] = [];
    for (let i = 0; i < run.length - 1; i++) {
      const p = run[i];
      const q = run[i + 1];
      const t = twinOf(r, p);
      if (t && same(t, q)) {
        const f = findPort(r, p)!;
        via.push(`${f.item.name || "Unnamed"} ${describe(r, f.port.face === "front" ? p : q, false)}`);
      } else {
        const cab = r.cables.find((x) => (same(x.from, p) && same(x.to, q)) || (same(x.from, q) && same(x.to, p)));
        cables.push(cab?.label || "cable");
      }
    }

    const notes: string[] = [];
    const ff = findPort(r, first);
    const fl = findPort(r, last);
    if (ff?.port.dir === "in") notes.push("starts at an input");
    if (fl?.port.dir === "out") notes.push("ends at an output");
    if (ff?.port.through) notes.push("start is a patch panel jack with nothing behind it");
    if (fl?.port.through) notes.push("end is a patch panel jack with nothing behind it");
    const type = portTypes.find((t) => t.id === (ff?.port.type === "other" ? fl?.port.type : ff?.port.type))?.label ?? "";
    flows.push({ n: flows.length + 1, type, from: describe(r, first), to: describe(r, last), via, cables, note: notes.join("; ") });
  }
  return flows;
}

/** Every jack on every patch panel, with what is plugged into each side. For printing labels. */
export function panelRows(r: Racks): PanelRow[] {
  const out: PanelRow[] = [];
  for (const k of r.racks)
    for (const i of k.items) {
      for (const p of i.ports) {
        if (!p.through || p.face !== "front") continue;
        const ref = (id: string): PortRef => ({ rack: k.id, item: i.id, port: id });
        const goes = (id: string) => {
          const c = r.cables.find((x) => same(x.from, ref(id)) || same(x.to, ref(id)));
          return c ? describe(r, farEnd2(c, ref(id))) : "";
        };
        out.push({ rack: k.name, panel: i.name || "Unnamed", jack: p.name, label: p.label ?? "", front: goes(p.id), rear: goes(p.through) });
      }
    }
  return out;
}
const farEnd2 = (c: RackCable, from: PortRef) => (same(c.from, from) ? c.to : c.from);

const csvCell = (v: string | number) => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const toCsv = (rows: (string | number)[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

export const flowCsv = (r: Racks) => toCsv([["#", "Signal", "From", "Via patch panel", "To", "Cables", "Check"], ...signalFlows(r).map((f) => [f.n, f.type, f.from, f.via.join(" > "), f.to, f.cables.join(" > "), f.note])]);

export const panelCsv = (r: Racks) => toCsv([["Rack", "Patch panel", "Jack", "Label", "Front goes to", "Back goes to"], ...panelRows(r).map((p) => [p.rack, p.panel, p.jack, p.label, p.front, p.rear])]);
