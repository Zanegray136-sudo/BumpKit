import { useEffect, useMemo, useRef, useState } from "react";
import { cableType, portTypes, type PortRef, type Racks } from "../utils/rack";
import { cableRoute, eyeOf, facing, fitCamera, portWorld, projector, rackHeight, rackX, sceneBoxes, type Box, type Cam, type V3 } from "../utils/rack3d";

type Hit =
  | { kind: "port"; x: number; y: number; r: number; ref: PortRef }
  | { kind: "item"; poly: { x: number; y: number }[]; rack: string; item: string }
  | { kind: "cable"; pts: { x: number; y: number }[]; id: string };

type Props = {
  racks: Racks;
  selItem: { rack: string; item: string } | null;
  selCable: string;
  pending: PortRef | null;
  onPickItem: (rack: string, item: string) => void;
  onPickPort: (ref: PortRef) => void;
  onPickCable: (id: string) => void;
  onPickNothing: () => void;
};

const colourOf = (t: string) => portTypes.find((p) => p.id === t)?.colour ?? "#e4e4e7";
const hex = (c: string): V3 => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const LIGHT: V3 = (() => {
  const l: V3 = [-0.3, 0.9, 0.6];
  const m = Math.hypot(...l);
  return [l[0] / m, l[1] / m, l[2] / m];
})();

const FACES: { n: V3; c: number[][] }[] = [
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [-1, 0, 0], c: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]] },
  { n: [0, 1, 0], c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
  { n: [0, -1, 0], c: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const segDist = (px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
};
const inPoly = (x: number, y: number, p: { x: number; y: number }[]) => {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) inside = !inside;
  return inside;
};

/** The racks in 3D with their patch cables. Drag to turn, scroll to zoom, click a connector to start a cable and click another to finish it. */
export default function Rack3D({ racks, selItem, selCable, pending, onPickItem, onPickPort, onPickCable, onPickNothing }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const hits = useRef<Hit[]>([]);
  const down = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const [cam, setCam] = useState<Cam>(() => fitCamera(racks, 1.4));
  const fitKey = racks.racks.map((k) => `${k.id}:${k.ru}`).join();
  const boxes = useMemo(() => sceneBoxes(racks), [racks]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(280, Math.round(el.clientWidth)), h: Math.max(360, Math.min(680, Math.round(window.innerHeight * 0.68))) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep the angle but refit when a rack is added, removed or resized.
  useEffect(() => {
    setCam((c) => ({ ...fitCamera(racks, size.w / size.h), yaw: c.yaw, pitch: c.pitch }));
  }, [fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setCam((c) => ({ ...c, dist: Math.max(0.5, Math.min(15, c.dist * Math.exp(e.deltaY * 0.0012))) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  useEffect(() => {
    const el = cv.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const { w, h } = size;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0c0c0e";
    ctx.fillRect(0, 0, w, h);
    const pr = projector(cam, w, h);
    const eye = eyeOf(cam);
    const hitList: Hit[] = [];

    // floor
    const fx = (racks.racks.length * 0.95) / 2 + 0.5;
    const floor = ([[-fx, 0, -0.9], [fx, 0, -0.9], [fx, 0, 0.9], [-fx, 0, 0.9]] as V3[]).map((p) => pr.project(p));
    if (floor.every(Boolean)) {
      ctx.beginPath();
      floor.forEach((p, i) => (i ? ctx.lineTo(p!.x, p!.y) : ctx.moveTo(p!.x, p!.y)));
      ctx.closePath();
      ctx.fillStyle = "#141417";
      ctx.fill();
      ctx.strokeStyle = "#27272a";
      ctx.stroke();
    }

    // solids, far to near
    type Face = { box: Box; pts: { x: number; y: number }[]; depth: number; n: V3; centre: V3 };
    const faces: Face[] = [];
    for (const b of boxes) {
      for (const f of FACES) {
        const world = f.c.map((q) => [b.min[0] + q[0] * (b.max[0] - b.min[0]), b.min[1] + q[1] * (b.max[1] - b.min[1]), b.min[2] + q[2] * (b.max[2] - b.min[2])] as V3);
        const centre: V3 = [0, 1, 2].map((k) => world.reduce((a, p) => a + p[k], 0) / 4) as V3;
        if (!facing(eye, centre, f.n)) continue;
        const pts = world.map((p) => pr.project(p));
        if (pts.some((p) => !p)) continue;
        faces.push({ box: b, pts: pts as { x: number; y: number; z: number }[], depth: Math.hypot(eye[0] - centre[0], eye[1] - centre[1], eye[2] - centre[2]), n: f.n, centre });
      }
    }
    faces.sort((a, b) => b.depth - a.depth);
    for (const f of faces) {
      const [r, g, bl] = hex(f.box.colour);
      const k = 0.4 + 0.6 * Math.max(0, f.n[0] * LIGHT[0] + f.n[1] * LIGHT[1] + f.n[2] * LIGHT[2]);
      ctx.beginPath();
      f.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(bl * k)})`;
      ctx.fill();
      const chosen = f.box.kind === "item" && selItem && selItem.item === f.box.item && selItem.rack === f.box.rack;
      ctx.strokeStyle = chosen ? "#facc15" : "rgba(0,0,0,0.55)";
      ctx.lineWidth = chosen ? 2 : 0.8;
      ctx.stroke();
      if (f.box.kind === "item") hitList.push({ kind: "item", poly: f.pts.map((p) => ({ x: p.x, y: p.y })), rack: f.box.rack, item: f.box.item! });
      // name on a face that points at the camera
      if ((f.n[2] === 1 || f.n[2] === -1) && f.box.kind === "item") {
        const dx = eye[0] - f.centre[0];
        const dy = eye[1] - f.centre[1];
        const dz = eye[2] - f.centre[2];
        const cos = (f.n[2] * dz) / Math.hypot(dx, dy, dz);
        const xs = f.pts.map((p) => p.x);
        const ys = f.pts.map((p) => p.y);
        const bw = Math.max(...xs) - Math.min(...xs);
        const bh = Math.max(...ys) - Math.min(...ys);
        if (cos > 0.55 && bh >= 11 && bw > 50) {
          const fs = Math.max(8, Math.min(14, bh * 0.45));
          ctx.font = `600 ${fs}px system-ui, sans-serif`;
          let text = f.box.label ?? "";
          while (text.length > 1 && ctx.measureText(text).width > bw - 12) text = `${text.slice(0, -2)}…`;
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.textBaseline = "middle";
          ctx.fillText(text, Math.min(...xs) + 8, (Math.min(...ys) + Math.max(...ys)) / 2 - (bh > 30 ? bh * 0.18 : 0));
        }
      }
    }

    // rack names
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillStyle = "#e4e4e7";
    for (const k of racks.racks) {
      const p = pr.project([rackX(racks, k.id), rackHeight(k.ru) + 0.07, 0]);
      if (p) ctx.fillText(`${k.name} (${k.ru}U)`, p.x, p.y);
    }
    ctx.textAlign = "left";

    // cables
    for (const c of racks.cables) {
      const route = cableRoute(racks, c);
      const a = portWorld(racks, c.from);
      const b = portWorld(racks, c.to);
      if (!route || !a || !b) continue;
      const pts = route.map((p) => pr.project(p));
      if (pts.some((p) => !p)) continue;
      const seen = (facing(eye, a.pos, a.out) ? 1 : 0) + (facing(eye, b.pos, b.out) ? 1 : 0);
      const type = cableType(racks, c);
      const line = pts as { x: number; y: number; z: number }[];
      const mid = line[Math.floor(line.length / 2)];
      const width = Math.max(1.6, Math.min(4.5, (0.012 * pr.focal) / mid.z));
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.globalAlpha = seen === 2 ? 1 : seen === 1 ? 0.6 : 0.28;
      if (c.id === selCable) {
        ctx.beginPath();
        line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = width + 4;
        ctx.stroke();
      }
      ctx.beginPath();
      line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = colourOf(type);
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.globalAlpha = 1;
      hitList.push({ kind: "cable", pts: line.map((p) => ({ x: p.x, y: p.y })), id: c.id });
    }

    // connectors
    for (const k of racks.racks) {
      for (const it of k.items) {
        for (const p of it.ports) {
          const ref: PortRef = { rack: k.id, item: it.id, port: p.id };
          const w = portWorld(racks, ref);
          if (!w || !facing(eye, w.pos, w.out)) continue;
          const s = pr.project(w.pos);
          if (!s) continue;
          const r = Math.max(2.5, Math.min(7, (0.0065 * pr.focal) / s.z));
          const used = racks.cables.some((c) => (c.from.port === p.id && c.from.item === it.id) || (c.to.port === p.id && c.to.item === it.id));
          const isPending = pending && pending.port === p.id && pending.item === it.id;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
          ctx.fillStyle = used ? colourOf(p.type) : "#09090b";
          ctx.fill();
          ctx.lineWidth = isPending ? 2.5 : 1.3;
          ctx.strokeStyle = isPending ? "#ffffff" : colourOf(p.type);
          ctx.stroke();
          if (isPending) {
            ctx.beginPath();
            ctx.arc(s.x, s.y, r + 4, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(255,255,255,0.5)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          hitList.push({ kind: "port", x: s.x, y: s.y, r: Math.max(r + 3, 9), ref });
        }
      }
    }
    hits.current = hitList;
  }, [cam, size, boxes, racks, selItem, selCable, pending]);

  const pick = (x: number, y: number) => {
    const list = hits.current;
    let best: Hit | null = null;
    let bd = Infinity;
    for (const h of list) if (h.kind === "port") {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d <= h.r && d < bd) (best = h, (bd = d));
    }
    if (!best) {
      let cd = 7;
      for (const h of list) if (h.kind === "cable") for (let i = 1; i < h.pts.length; i++) {
        const d = segDist(x, y, h.pts[i - 1], h.pts[i]);
        if (d < cd) (best = h, (cd = d));
      }
    }
    if (!best) for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      if (h.kind === "item" && inPoly(x, y, h.poly)) {
        best = h;
        break;
      }
    }
    if (!best) return onPickNothing();
    if (best.kind === "port") onPickPort(best.ref);
    else if (best.kind === "cable") onPickCable(best.id);
    else onPickItem(best.rack, best.item);
  };

  const view = (v: "front" | "rear" | "side" | "angle") => setCam(fitCamera(racks, size.w / size.h, v));
  const zoom = (f: number) => setCam((c) => ({ ...c, dist: Math.max(0.5, Math.min(15, c.dist * f)) }));

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-zinc-500">View</span>
        {(["front", "rear", "side", "angle"] as const).map((v) => (
          <button key={v} type="button" className="btn !px-2 !py-1 text-xs" onClick={() => view(v)}>
            {v[0].toUpperCase() + v.slice(1)}
          </button>
        ))}
        <button type="button" className="btn !px-2 !py-1 text-xs" aria-label="Zoom in" onClick={() => zoom(0.8)}>
          +
        </button>
        <button type="button" className="btn !px-2 !py-1 text-xs" aria-label="Zoom out" onClick={() => zoom(1.25)}>
          −
        </button>
      </div>
      <div ref={wrap} className="overflow-hidden rounded-lg border border-zinc-800">
        <canvas
          ref={cv}
          tabIndex={0}
          role="img"
          aria-label={`3D view of ${racks.racks.length} rack${racks.racks.length === 1 ? "" : "s"} with ${racks.cables.length} patch cable${racks.cables.length === 1 ? "" : "s"}. Arrow keys turn the view, plus and minus zoom.`}
          style={{ width: size.w, height: size.h, display: "block", touchAction: "none", cursor: down.current ? "grabbing" : "grab" }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            down.current = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: false };
          }}
          onPointerMove={(e) => {
            const d = down.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (Math.hypot(dx, dy) > 4) d.moved = true;
            if (d.moved) setCam((c) => ({ ...c, yaw: d.yaw - dx * 0.006, pitch: Math.max(-0.3, Math.min(1.4, d.pitch + dy * 0.006)) }));
          }}
          onPointerUp={(e) => {
            const d = down.current;
            down.current = null;
            if (d && !d.moved) {
              const box = e.currentTarget.getBoundingClientRect();
              pick(e.clientX - box.left, e.clientY - box.top);
            }
          }}
          onPointerCancel={() => (down.current = null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") (e.preventDefault(), setCam((c) => ({ ...c, yaw: c.yaw + 0.1 })));
            else if (e.key === "ArrowRight") (e.preventDefault(), setCam((c) => ({ ...c, yaw: c.yaw - 0.1 })));
            else if (e.key === "ArrowUp") (e.preventDefault(), setCam((c) => ({ ...c, pitch: Math.min(1.4, c.pitch + 0.08) })));
            else if (e.key === "ArrowDown") (e.preventDefault(), setCam((c) => ({ ...c, pitch: Math.max(-0.3, c.pitch - 0.08) })));
            else if (e.key === "+" || e.key === "=") zoom(0.85);
            else if (e.key === "-") zoom(1.18);
          }}
        />
      </div>
      <p className="mt-1.5 text-xs text-zinc-500">Drag to turn, scroll to zoom. Click a connector, then another, to run a cable. Click a cable or a unit to select it. Hollow rings are free connectors. Cables fade when their connectors face away from you, so use Front and Rear.</p>
    </div>
  );
}

