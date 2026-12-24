import { useRef, useState } from "react";
import { cableType, findPort, portTypes, sideOf, type Port, type PortRef, type Rack, type RackItem, type Racks } from "../utils/rack";
import { kindColour } from "../utils/rack3d";

const U = 24;
const LABEL = 22;
const RAIL = 10;
const INNER = 224;
const GAP = 34;
const TOP = 30;
const PAD = 8;
const RW = LABEL + RAIL * 2 + INNER;

type Props = {
  racks: Racks;
  face: "front" | "rear";
  selItem: { rack: string; item: string } | null;
  selCable: string;
  pending: PortRef | null;
  onPickItem: (rack: string, item: string) => void;
  onPickPort: (ref: PortRef) => void;
  onJoin: (a: PortRef, b: PortRef) => void;
  onPickCable: (id: string) => void;
  onPickNothing: () => void;
};

const colourOf = (t: string) => portTypes.find((p) => p.id === t)?.colour ?? "#e4e4e7";

/** The racks flat, front or back, with the connectors and cables on that side. Drag from one connector to another, or click one then the other. */
export default function RackPatch2D({ racks, face, selItem, selCable, pending, onPickItem, onPickPort, onJoin, onPickCable, onPickNothing }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ from: PortRef; x: number; y: number; x0: number; y0: number } | null>(null);

  // From behind, the racks and the connectors along each unit run the other way.
  const order: Rack[] = face === "rear" ? [...racks.racks].reverse() : racks.racks;
  const tall = Math.max(4, ...racks.racks.map((k) => k.ru));
  const W = PAD * 2 + order.length * RW + Math.max(0, order.length - 1) * GAP;
  const H = TOP + tall * U + 16;

  const hx = (it: RackItem) => (sideOf(it) === "R" ? INNER / 2 : 0);
  const hw = (it: RackItem) => (it.half ? INNER / 2 - 2 : INNER - 2);
  const geo = (rack: Rack, idx: number) => {
    const x0 = PAD + idx * (RW + GAP);
    const xi = x0 + LABEL + RAIL;
    const yOf = (it: RackItem) => TOP + (tall - (it.slot + it.ru - 1)) * U;
    return { x0, xi, yOf, base: TOP + (tall - rack.ru) * U };
  };
  const portXY = (rack: Rack, idx: number, it: RackItem, p: Port) => {
    const g = geo(rack, idx);
    const same = it.ports.filter((q) => q.face === p.face);
    const sd = sideOf(it);
    const span = sd === "F" ? INNER - 20 : INNER / 2 - 14;
    let rel = ((same.findIndex((q) => q.id === p.id) + 0.5) * span) / same.length - span / 2;
    if (face === "rear") rel = -rel;
    const shift = sd === "F" ? 0 : sd === "L" ? -INNER / 4 : INNER / 4;
    return { x: g.xi + INNER / 2 + shift + rel, y: g.yOf(it) + it.ru * U - 8 };
  };
  const where = new Map<string, { x: number; y: number }>();
  order.forEach((k, idx) => k.items.forEach((it) => it.ports.forEach((p) => p.face === face && where.set(`${k.id}|${it.id}|${p.id}`, portXY(k, idx, it, p)))));
  const key = (r: PortRef) => `${r.rack}|${r.item}|${r.port}`;

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const shown = racks.cables.filter((c) => where.has(key(c.from)) && where.has(key(c.to)));
  const hidden = racks.cables.length - shown.length;
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dir = b.x === a.x ? 0 : Math.sign(b.x - a.x);
    const bulge = 26 + Math.abs(b.y - a.y) * 0.18;
    // Cables inside one rack loop out to the nearer side; cables between racks head toward each other.
    if (Math.abs(a.x - b.x) < RW * 0.8) {
      const side = (a.x + b.x) / 2 < (Math.floor((a.x - PAD) / (RW + GAP)) * (RW + GAP) + PAD + RW / 2) ? -1 : 1;
      return `M${a.x},${a.y} C${a.x + side * bulge},${a.y} ${b.x + side * bulge},${b.y} ${b.x},${b.y}`;
    }
    return `M${a.x},${a.y} C${a.x + dir * 60},${a.y + 14} ${b.x - dir * 60},${b.y + 14} ${b.x},${b.y}`;
  };

  const startDrag = (e: React.PointerEvent, ref: PortRef) => {
    e.stopPropagation();
    const p = toSvg(e);
    const at = where.get(key(ref))!;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({ from: ref, x: p.x, y: p.y, x0: at.x, y0: at.y });
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag;
    setDrag(null);
    if (!d) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const t = hit?.dataset?.port?.split("|");
    if (t && t.length === 3 && key(d.from) !== t.join("|")) onJoin(d.from, { rack: t[0], item: t[1], port: t[2] });
    else onPickPort(d.from);
  };

  if (racks.racks.length === 0) return null;
  return (
    <div>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full select-none"
        style={{ minWidth: Math.min(W, 520), maxHeight: "78vh" }}
        role="group"
        aria-label={`Racks from the ${face}, with connectors and cables`}
        onPointerMove={(e) => drag && setDrag({ ...drag, ...toSvg(e) })}
        onClick={(e) => e.target === e.currentTarget && onPickNothing()}
      >
        {order.map((k, idx) => {
          const g = geo(k, idx);
          return (
            <g key={k.id}>
              <text x={g.x0 + RW / 2} y={18} textAnchor="middle" fontSize="12" fontWeight="600" fill="#e4e4e7">
                {k.name} ({k.ru}U)
              </text>
              <rect x={g.x0 + LABEL} y={g.base} width={RAIL * 2 + INNER} height={k.ru * U} rx="2" fill="#18181b" stroke="#52525b" onClick={onPickNothing} />
              {Array.from({ length: k.ru }, (_, n) => (
                <text key={n} x={g.x0 + LABEL - 4} y={g.base + (k.ru - 1 - n) * U + U / 2 + 3} textAnchor="end" fontSize="9" fill="#71717a">
                  {n + 1}
                </text>
              ))}
              {k.items.map((it) => {
                const y = g.yOf(it);
                const sel = selItem && selItem.item === it.id && selItem.rack === k.id;
                return (
                  <g key={it.id} onClick={(e) => (e.stopPropagation(), onPickItem(k.id, it.id))} style={{ cursor: "pointer" }}>
                    <rect x={g.xi + 1 + hx(it)} y={y + 1} width={hw(it)} height={it.ru * U - 2} rx="2" fill={kindColour[it.kind]} fillOpacity="0.85" stroke={sel ? "#facc15" : "#ffffff"} strokeOpacity={sel ? 1 : 0.2} strokeWidth={sel ? 2 : 1} />
                    <text x={g.xi + 6 + hx(it)} y={y + 11} fontSize="9.5" fontWeight="600" fill="#fafafa">
                      {(it.name || "Unnamed").length > (it.half ? 15 : 34) ? `${(it.name || "").slice(0, it.half ? 14 : 33)}…` : it.name || "Unnamed"}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {shown.map((c) => {
          const a = where.get(key(c.from))!;
          const b = where.get(key(c.to))!;
          const d = curve(a, b);
          const col = colourOf(cableType(racks, c));
          return (
            <g key={c.id}>
              {c.id === selCable && <path d={d} fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />}
              <path d={d} fill="none" stroke={col} strokeWidth="2" strokeLinecap="round" />
              <path d={d} fill="none" stroke="transparent" strokeWidth="10" style={{ cursor: "pointer" }} onClick={(e) => (e.stopPropagation(), onPickCable(c.id))}>
                <title>{c.label}</title>
              </path>
            </g>
          );
        })}

        {order.map((k) =>
          k.items.map((it) =>
            it.ports
              .filter((p) => p.face === face)
              .map((p) => {
                const at = where.get(`${k.id}|${it.id}|${p.id}`)!;
                const used = racks.cables.some((c) => (c.from.port === p.id && c.from.item === it.id) || (c.to.port === p.id && c.to.item === it.id));
                const isPending = pending && pending.port === p.id && pending.item === it.id;
                const ref: PortRef = { rack: k.id, item: it.id, port: p.id };
                const f = findPort(racks, ref);
                return (
                  <g key={p.id} data-port={`${k.id}|${it.id}|${p.id}`} style={{ cursor: "crosshair", touchAction: "none" }} onPointerDown={(e) => startDrag(e, ref)} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>
                    <circle data-port={`${k.id}|${it.id}|${p.id}`} cx={at.x} cy={at.y} r="7" fill="transparent" />
                    <circle data-port={`${k.id}|${it.id}|${p.id}`} cx={at.x} cy={at.y} r="3.6" fill={used ? colourOf(p.type) : "#09090b"} stroke={isPending ? "#ffffff" : colourOf(p.type)} strokeWidth={isPending ? 2.2 : 1.2} />
                    <title>{`${f?.item.name || "Unnamed"} ${p.name} (${p.type})`}</title>
                  </g>
                );
              })
          )
        )}
        {drag && <line x1={drag.x0} y1={drag.y0} x2={drag.x} y2={drag.y} stroke="#ffffff" strokeWidth="1.8" strokeDasharray="4 3" pointerEvents="none" />}
      </svg>
      {hidden > 0 && <p className="mt-1 text-xs text-zinc-500">{hidden} cable{hidden === 1 ? " is" : "s are"} on the {face === "front" ? "back" : "front"} or run between the two sides. Switch to the {face === "front" ? "back" : "front"} to see {hidden === 1 ? "it" : "them"}.</p>}
    </div>
  );
}
