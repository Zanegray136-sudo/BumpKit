import { useRef, useState } from "react";
import { fits, sideOf, type Rack, type RackKind, type Side } from "../utils/rack";

const U = 26;
const LABEL = 30;
const RAIL = 12;
const INNER = 226;
const TOP = 26;

const fill: Record<RackKind, string> = {
  audio: "#2563eb",
  video: "#7c3aed",
  network: "#0d9488",
  power: "#d97706",
  lighting: "#db2777",
  panel: "#3f3f46",
  other: "#52525b",
};

type Props = {
  rack: Rack;
  selId: string;
  onSelect: (id: string) => void;
  onMove: (id: string, slot: number, side?: "L" | "R") => void;
  onNudge: (id: string, dir: 1 | -1) => void;
};

/** The front of a rack, drawn to scale. Drag gear up and down, or use the arrow keys on a selected item. */
export default function RackElevation({ rack, selId, onSelect, onMove, onNudge }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; y: number; slot: number; px: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; slot: number; side: Side } | null>(null);

  const W = LABEL + RAIL * 2 + INNER + 8;
  const H = TOP + rack.ru * U + 10;
  const yOf = (slot: number, ru: number) => TOP + (rack.ru - (slot + ru - 1)) * U;
  const x0 = LABEL + RAIL;

  const start = (e: React.PointerEvent<SVGGElement>, id: string, slot: number) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, y: e.clientY, slot, px: (box.height / H) * U, moved: false };
    onSelect(id);
  };
  const move = (e: React.PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d) return;
    const it = rack.items.find((i) => i.id === d.id);
    if (!it) return;
    const want = d.slot + Math.round(-(e.clientY - d.y) / d.px);
    if (want !== d.slot) d.moved = true;
    // Walk back toward where it started until it fits, so it stops against its neighbours.
    const box = svg.current?.getBoundingClientRect();
    const fx = box ? ((e.clientX - box.left) / box.width) * W : x0 + INNER / 2;
    const wantSide: Side = !it.half ? "F" : fx < x0 + INNER / 2 ? "L" : "R";
    if (wantSide !== sideOf(it)) d.moved = true;
    let side = wantSide;
    let s = Math.max(1, Math.min(rack.ru - it.ru + 1, want));
    const step = s > d.slot ? -1 : 1;
    while (s !== d.slot && !fits(rack, s, it.ru, d.id, side)) s += step;
    // Dropping on the other half is only allowed where it is free.
    if (!fits(rack, s, it.ru, d.id, side)) side = sideOf(it);
    setGhost(d.moved ? { id: d.id, slot: s, side } : null);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    const was = d ? rack.items.find((i) => i.id === d.id) : undefined;
    if (d && ghost && was && (ghost.slot !== d.slot || ghost.side !== sideOf(was))) onMove(d.id, ghost.slot, ghost.side === "F" ? undefined : ghost.side);
    setGhost(null);
  };

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-[22rem] select-none" role="group" aria-label={`${rack.name}, ${rack.ru} units`}>
      <text x={LABEL + RAIL + INNER / 2} y={16} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
        {rack.name} ({rack.ru}U)
      </text>
      <rect x={LABEL} y={TOP} width={RAIL * 2 + INNER} height={rack.ru * U} rx="2" fill="#18181b" stroke="#52525b" />
      <rect x={LABEL} y={TOP} width={RAIL} height={rack.ru * U} fill="#27272a" />
      <rect x={x0 + INNER} y={TOP} width={RAIL} height={rack.ru * U} fill="#27272a" />
      {Array.from({ length: rack.ru }, (_, n) => {
        const slot = n + 1;
        const y = yOf(slot, 1);
        return (
          <g key={slot}>
            <line x1={x0} x2={x0 + INNER} y1={y} y2={y} stroke="#3f3f46" strokeWidth="0.6" />
            <circle cx={LABEL + RAIL / 2} cy={y + U / 2} r="1.6" fill="#52525b" />
            <circle cx={x0 + INNER + RAIL / 2} cy={y + U / 2} r="1.6" fill="#52525b" />
            <text x={LABEL - 5} y={y + U / 2 + 3.5} textAnchor="end" fontSize="10" fill="#a1a1aa">
              {slot}
            </text>
          </g>
        );
      })}
      {rack.items.map((it) => {
        const slot = ghost?.id === it.id ? ghost.slot : it.slot;
        const sd: Side = ghost?.id === it.id ? ghost.side : sideOf(it);
        const dx = sd === "R" ? INNER / 2 : 0;
        const bw = sd === "F" ? INNER - 2 : INNER / 2 - 2;
        const y = yOf(slot, it.ru);
        const h = it.ru * U;
        const sel = it.id === selId;
        const cap = sd === "F" ? 34 : 15;
        const name = it.name.length > cap ? `${it.name.slice(0, cap - 1)}…` : it.name;
        const sub = [it.brand, it.watts ? `${it.watts} W` : "", it.kg ? `${it.kg} kg` : ""].filter(Boolean).join("  ");
        return (
          <g
            key={it.id}
            tabIndex={0}
            role="button"
            aria-label={`${it.name || "Unnamed"}, ${it.ru}U${sd === "F" ? "" : sd === "L" ? " left half" : " right half"} at ${slot}${sel ? ", selected" : ""}`}
            aria-pressed={sel}
            style={{ cursor: "grab", touchAction: "none", outline: "none" }}
            opacity={ghost?.id === it.id ? 0.75 : 1}
            onPointerDown={(e) => start(e, it.id, it.slot)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") (e.preventDefault(), onNudge(it.id, 1));
              else if (e.key === "ArrowDown") (e.preventDefault(), onNudge(it.id, -1));
              else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), onSelect(it.id));
            }}
          >
            <rect x={x0 + 1 + dx} y={y + 1} width={bw} height={h - 2} rx="2" fill={fill[it.kind]} fillOpacity={it.kind === "panel" ? 0.9 : 0.85} stroke={sel ? "#facc15" : "#ffffff"} strokeOpacity={sel ? 1 : 0.25} strokeWidth={sel ? 2 : 1} />
            <text x={x0 + 8 + dx} y={y + (it.ru > 1 && sub ? 15 : h / 2 + 4)} fontSize="11.5" fontWeight="600" fill="#fafafa">
              {name || "Unnamed"}
            </text>
            {it.ru > 1 && sub && sd === "F" && (
              <text x={x0 + 8} y={y + 29} fontSize="10" fill="#e4e4e7" fillOpacity="0.85">
                {sub.length > 38 ? `${sub.slice(0, 37)}…` : sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
