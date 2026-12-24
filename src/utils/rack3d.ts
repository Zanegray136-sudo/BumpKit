import { findPort, sideOf, type PortRef, type RackCable, type RackKind, type Racks } from "./rack";

export type V3 = [number, number, number];

/** Real rack sizes, in metres. */
export const U_M = 0.04445;
export const RACK_W = 0.4826;
export const RACK_D = 0.6;
export const FOOT = 0.05;
export const SPACING = 0.95;
const ITEM_D = 0.4;
const PANEL_D = 0.02;
const FRONT_Z = RACK_D / 2 - 0.03;
const BASE_Y = FOOT + 0.02;

export const kindColour: Record<RackKind, string> = {
  audio: "#2563eb",
  video: "#7c3aed",
  network: "#0d9488",
  power: "#d97706",
  lighting: "#db2777",
  panel: "#52525b",
  other: "#6b7280",
};

export type Box = { min: V3; max: V3; colour: string; kind: "frame" | "item"; rack: string; item?: string; label?: string };

/** The middle of each rack along the row, so a row of racks sits centred on zero. */
export const rackX = (r: Racks, rackId: string) => (r.racks.findIndex((k) => k.id === rackId) - (r.racks.length - 1) / 2) * SPACING;
export const rackHeight = (ru: number) => BASE_Y + ru * U_M + 0.04;

/** Every solid in the scene as a box: rack frames and the gear in them. */
export function sceneBoxes(r: Racks): Box[] {
  const out: Box[] = [];
  for (const k of r.racks) {
    const ox = rackX(r, k.id);
    const hw = RACK_W / 2 + 0.02;
    const hd = RACK_D / 2;
    const top = rackHeight(k.ru);
    const frame = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => out.push({ min: [ox + x0, y0, z0], max: [ox + x1, y1, z1], colour: "#27272a", kind: "frame", rack: k.id });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame(sx * hw - (sx > 0 ? 0.03 : 0), FOOT, sz * hd - (sz > 0 ? 0.03 : 0), sx * hw + (sx < 0 ? 0.03 : 0), top - 0.02, sz * hd + (sz < 0 ? 0.03 : 0));
    frame(-hw, FOOT - 0.02, -hd, hw, FOOT + 0.02, hd);
    frame(-hw, top - 0.02, -hd, hw, top, hd);
    for (const i of k.items) {
      const d = i.kind === "panel" ? PANEL_D : ITEM_D;
      out.push({
        min: [ox - RACK_W / 2 + 0.005 + (sideOf(i) === "R" ? RACK_W / 2 - 0.005 + 0.003 : 0), BASE_Y + (i.slot - 1) * U_M + 0.0015, FRONT_Z - d],
        max: [ox + RACK_W / 2 - 0.005 - (sideOf(i) === "L" ? RACK_W / 2 - 0.005 + 0.003 : 0), BASE_Y + (i.slot - 1 + i.ru) * U_M - 0.0015, FRONT_Z],
        colour: kindColour[i.kind],
        kind: "item",
        rack: k.id,
        item: i.id,
        label: i.name || "Unnamed",
      });
    }
  }
  return out;
}

/** Where a connector is in the scene, and which way a cable leaves it. */
export function portWorld(r: Racks, ref: PortRef): { pos: V3; out: V3 } | null {
  const f = findPort(r, ref);
  if (!f) return null;
  const same = f.item.ports.filter((p) => p.face === f.port.face);
  const n = same.length;
  const idx = same.findIndex((p) => p.id === f.port.id);
  const sd = sideOf(f.item);
  const span = sd === "F" ? RACK_W - 0.06 : RACK_W / 2 - 0.04;
  const centre = rackX(r, f.rack.id) + (sd === "L" ? -RACK_W / 4 : sd === "R" ? RACK_W / 4 : 0);
  const x = centre - span / 2 + ((idx + 0.5) * span) / n;
  const y = BASE_Y + (f.item.slot - 1 + f.item.ru / 2) * U_M;
  const depth = f.item.kind === "panel" ? PANEL_D : ITEM_D;
  return f.port.face === "front" ? { pos: [x, y, FRONT_Z], out: [0, 0, 1] } : { pos: [x, y, FRONT_Z - depth], out: [0, 0, -1] };
}

/** The curve a cable hangs along, as points in the scene. */
export function cableRoute(r: Racks, c: RackCable, steps = 24): V3[] | null {
  const a = portWorld(r, c.from);
  const b = portWorld(r, c.to);
  if (!a || !b) return null;
  const dist = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
  const d = Math.max(0.1, Math.min(0.45, 0.1 + dist * 0.35));
  const p1: V3 = [a.pos[0] + a.out[0] * d, a.pos[1] + a.out[1] * d, a.pos[2] + a.out[2] * d];
  const p2: V3 = [b.pos[0] + b.out[0] * d, b.pos[1] + b.out[1] * d, b.pos[2] + b.out[2] * d];
  const pts: V3[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const u = 1 - t;
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    pts.push([0, 1, 2].map((k) => w[0] * a.pos[k] + w[1] * p1[k] + w[2] * p2[k] + w[3] * b.pos[k]) as V3);
  }
  return pts;
}

export const routeLength = (pts: V3[]) => pts.reduce((a, p, i) => (i === 0 ? 0 : a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2])), 0);

export const standardLengths = [0.3, 0.5, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 50, 75, 100];

/** The cable to cut or buy: the run plus slack at each end, up to the next standard length. */
export function suggestLength(runM: number): number {
  const need = runM * 1.1 + 0.3;
  return standardLengths.find((l) => l >= need) ?? Math.ceil(need / 10) * 10;
}

// ---------------------------------------------------------------- camera

export type Cam = { yaw: number; pitch: number; dist: number; target: V3; fov: number };

export const eyeOf = (c: Cam): V3 => [c.target[0] + c.dist * Math.sin(c.yaw) * Math.cos(c.pitch), c.target[1] + c.dist * Math.sin(c.pitch), c.target[2] + c.dist * Math.cos(c.yaw) * Math.cos(c.pitch)];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A function that turns scene points into pixels, or null for points behind the camera. */
export function projector(c: Cam, w: number, h: number) {
  const eye = eyeOf(c);
  const f = norm(sub(c.target, eye));
  const right = norm(cross(f, [0, 1, 0]));
  const up = cross(right, f);
  const focal = h / 2 / Math.tan(c.fov / 2);
  return {
    eye,
    focal,
    project(p: V3): { x: number; y: number; z: number } | null {
      const v = sub(p, eye);
      const z = dot(v, f);
      if (z < 0.05) return null;
      return { x: w / 2 + (dot(v, right) / z) * focal, y: h / 2 - (dot(v, up) / z) * focal, z };
    },
  };
}

/** A camera that has every rack in view. */
export function fitCamera(r: Racks, aspect: number, view: "front" | "rear" | "side" | "angle" = "angle"): Cam {
  const fov = (40 * Math.PI) / 180;
  const tall = Math.max(0.8, ...r.racks.map((k) => rackHeight(k.ru)));
  const wide = Math.max(1, r.racks.length * SPACING);
  const fitV = (tall * 1.3) / 2 / Math.tan(fov / 2);
  const fitH = (wide * 1.15) / 2 / (Math.tan(fov / 2) * aspect);
  const dist = Math.max(fitV, fitH, 1.2);
  const yaw = view === "front" ? 0 : view === "rear" ? Math.PI : view === "side" ? Math.PI / 2 : 0.55;
  return { yaw, pitch: view === "angle" ? 0.28 : 0.05, dist, target: [0, tall / 2, 0], fov };
}

/** True when the camera is on the side of a plane that the normal points to. */
export const facing = (eye: V3, point: V3, normal: V3) => dot(normal, sub(eye, point)) > 0;
