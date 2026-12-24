import { describe, it, expect } from "vitest";
import { addBlanks, addItem, addRack, duplicateItem, duplicateRack, emptyRacks, fits, freeUnits, heavyToBottom, moveItem, nudgeItem, packRack, parseRacks, patchItem, patchRack, rackChecks, rackCsv, rackLibrary, rackSummary, rackTotals, removeItem, removeRack, type RackDef } from "../src/utils/rack";
import { patchPanelDef, patchPort, removePorts, connect, type PortRef } from "../src/utils/rack";
import { flowCsv, panelCsv, panelRows, signalFlows } from "../src/utils/rackFlow";
import { cleanShow } from "../src/utils/show";
import { rackGear, e2Config, e2Standard } from "../src/data/rackGear";

const def = (name: string, ru: number, watts = 0, kg = 0): RackDef => ({ name, brand: "", ru, watts, kg, kind: "audio", note: "" });
const start = () => {
  const a = addRack(emptyRacks(), "FOH", 12);
  return { r: a.racks, id: a.id };
};

describe("rack building", () => {
  it("adds gear in the lowest gap and refuses when it will not fit", () => {
    let { r, id } = start();
    r = addItem(r, id, def("Amp", 3)).racks;
    r = addItem(r, id, def("Switch", 1)).racks;
    const k = () => r.racks[0];
    expect(k().items.map((i) => i.slot).join()).toBe("1,4");
    expect(freeUnits(k())).toBe(8);
    expect(addItem(r, id, def("Huge", 9)).id).toBe("");
    expect(addItem(r, id, def("Exactly", 8)).id === "").toBe(false);
  });
  it("moves gear only where it fits", () => {
    let { r, id } = start();
    const a = addItem(r, id, def("A", 2));
    const b = addItem(a.racks, id, def("B", 2));
    r = b.racks;
    expect(moveItem(r, id, a.id, 2)).toBe(r);
    expect(moveItem(r, id, a.id, 12)).toBe(r);
    const moved = moveItem(r, id, b.id, 9);
    expect(moved.racks[0].items.find((i) => i.id === b.id)!.slot).toBe(9);
    expect(fits(moved.racks[0], 1, 2, a.id)).toBe(true);
  });
  it("nudges by one unit and swaps with a neighbour it touches", () => {
    let { r, id } = start();
    const a = addItem(r, id, def("A", 2));
    const b = addItem(a.racks, id, def("B", 1));
    r = b.racks;
    r = nudgeItem(r, id, a.id, 1);
    const slot = (i: string) => r.racks[0].items.find((x) => x.id === i)!.slot;
    expect(slot(b.id)).toBe(1);
    expect(slot(a.id)).toBe(2);
    r = nudgeItem(r, id, a.id, -1);
    expect(slot(a.id)).toBe(1);
    expect(slot(b.id)).toBe(3);
    expect(nudgeItem(r, id, a.id, -1)).toBe(r);
  });
  it("changes height only when there is room", () => {
    let { r, id } = start();
    const a = addItem(r, id, def("A", 2));
    const b = addItem(a.racks, id, def("B", 1));
    r = b.racks;
    const tall = patchItem(r, id, a.id, { ru: 3 });
    expect(tall.racks[0].items.find((i) => i.id === a.id)!.ru).toBe(2);
    const named = patchItem(r, id, a.id, { name: "Main amp", watts: 900 });
    expect(named.racks[0].items.find((i) => i.id === a.id)!.name).toBe("Main amp");
    expect(named.racks[0].items.find((i) => i.id === a.id)!.watts).toBe(900);
    const roomy = patchItem(r, id, b.id, { ru: 4 });
    expect(roomy.racks[0].items.find((i) => i.id === b.id)!.ru).toBe(4);
  });
  it("packs, sorts heavy to the bottom and fills with blanks", () => {
    let { r, id } = start();
    r = addItem(r, id, def("Light", 1, 10, 1), 5).racks;
    r = addItem(r, id, def("Heavy", 2, 10, 20), 9).racks;
    expect(packRack(r, id).racks[0].items.map((i) => i.slot).sort().join()).toBe("1,2");
    const hv = heavyToBottom(r, id).racks[0];
    expect(hv.items.find((i) => i.name === "Heavy")!.slot).toBe(1);
    const full = addBlanks(r, id).racks[0];
    expect(freeUnits(full)).toBe(0);
    expect(full.items.every((i, n, all) => fits({ ...full, items: all.filter((x) => x.id !== i.id) }, i.slot, i.ru))).toBe(true);
  });
  it("totals power, weight and heat, and warns", () => {
    let { r, id } = start();
    r = patchRack(r, id, { caseKg: 30, maxKg: 60 });
    r = addItem(r, id, def("Amp", 3, 2300, 20), 1).racks;
    r = addItem(r, id, def("Switch", 1, 0, 0), 4).racks;
    const k = r.racks[0];
    const t = rackTotals(k, { volts: 230 });
    expect(t.watts).toBe(2300);
    expect(t.amps).toBe(10);
    expect(t.kg).toBe(50);
    expect(t.btu).toBe(7848);
    expect(t.unknownPower).toBe(1);
    expect(rackChecks(k, { breaker: 8 })[0].level).toBe("error");
    expect(rackChecks(k, { breaker: 12 }).some((c) => c.level === "warn")).toBe(true);
    const over = patchRack(r, id, { maxKg: 40 }).racks[0];
    expect(rackChecks(over, { breaker: 32 }).some((c) => c.level === "error" && c.text.includes("40 kg"))).toBe(true);
    let t2 = start();
    t2.r = addItem(t2.r, t2.id, def("Heavy amp", 2, 0, 25), 10).racks;
    expect(rackChecks(t2.r.racks[0]).some((c) => c.text.includes("top third"))).toBe(true);
  });
  it("copies racks and items, and removes them", () => {
    let { r, id } = start();
    const a = addItem(r, id, def("A", 2));
    r = a.racks;
    const d = duplicateItem(r, id, a.id);
    expect(d.racks.racks[0].items.length).toBe(2);
    expect(d.racks.racks[0].items[1].slot).toBe(3);
    const rk = duplicateRack(d.racks, id);
    expect(rk.racks.racks.length).toBe(2);
    expect(rk.racks.racks[1].items[0].id === rk.racks.racks[0].items[0].id).toBe(false);
    expect(removeItem(d.racks, id, [a.id]).racks[0].items.length).toBe(1);
    expect(removeRack(rk.racks, id).racks.length).toBe(1);
  });
  it("will not shrink a rack below its gear", () => {
    let { r, id } = start();
    r = addItem(r, id, def("A", 2), 10).racks;
    expect(patchRack(r, id, { ru: 8 }).racks[0].ru).toBe(12);
    expect(patchRack(r, id, { ru: 16 }).racks[0].ru).toBe(16);
  });
  it("saves and reads back, dropping anything that overlaps", () => {
    let { r, id } = start();
    r = addItem(r, id, def("A", 2, 100, 3)).racks;
    const back = parseRacks(JSON.parse(JSON.stringify({ ...r, gear: [def("Mine", 1)] })));
    expect(back.racks[0].items[0].watts).toBe(100);
    expect(back.gear[0].name).toBe("Mine");
    const bad = parseRacks({ racks: [{ id: "x", name: "R", ru: 4, items: [{ name: "a", ru: 2, slot: 1 }, { name: "b", ru: 2, slot: 2 }, { name: "c", ru: 1, slot: 9 }] }] });
    expect(bad.racks[0].items.map((i) => i.name).join()).toBe("a");
    expect(parseRacks("nonsense").racks.length).toBe(0);
  });
  it("writes a list from top to bottom and a summary", () => {
    let { r, id } = start();
    r = addItem(r, id, def("Amp", 2, 500, 10)).racks;
    r = addItem(r, id, def("=Evil", 1)).racks;
    r = addItem(r, id, def("Amp", 2, 500, 10)).racks;
    const lines = rackCsv(r).split("\r\n");
    expect(lines[0].startsWith("Rack,Rack unit,Item")).toBe(true);
    expect(lines[1].includes("4-5")).toBe(true);
    expect(rackCsv(r).includes("'=Evil")).toBe(true);
    const sum = rackSummary(r);
    expect(sum[0].name).toBe("Amp");
    expect(sum[0].qty).toBe(2);
    expect(sum[0].kg).toBe(20);
  });
  it("has a library with no duplicate names and sensible heights", () => {
    const names = new Set<string>();
    for (const d of rackLibrary) {
      expect(names.has(d.name)).toBe(false);
      names.add(d.name);
      expect(d.ru >= 1 && d.ru <= 6).toBe(true);
    }
  });
  it("travels in a show file", () => {
    const a = addRack(emptyRacks(), "A", 8);
    const withItem = addItem(a.racks, a.id, def("Amp", 2, 100, 5)).racks;
    const show = cleanShow({ racks: JSON.parse(JSON.stringify(withItem)) });
    expect(show!.racks!.racks[0].items[0].name).toBe("Amp");
  });
});

import { addPorts, cableChecks, cableOn, cableType, connect, disconnect, findPort, patchPort, removePorts, renumberCables, type PortRef } from "../src/utils/rack";
import { cableRoute, eyeOf, fitCamera, portWorld, projector, rackX, routeLength, suggestLength } from "../src/utils/rack3d";
import { cableCsv, cableRows, cableSummary } from "../src/utils/rackCables";

const twoBoxes = () => {
  let a = addRack(emptyRacks(), "A", 12);
  a = { ...a, racks: addItem(a.racks, a.id, def("Console", 2)).racks };
  const ia = a.racks.racks[0].items[0].id;
  const b = addRack(a.racks, "B", 12);
  const withB = addItem(b.racks, b.id, def("Stage box", 2));
  const r0 = withB.racks;
  const r1 = addPorts(addPorts(r0, a.id, ia, { type: "xlr", dir: "out", face: "rear", count: 4, prefix: "Out" }), b.id, withB.id, { type: "xlr", dir: "in", face: "rear", count: 4, prefix: "In" });
  const ref = (rid: string, iid: string, n: number): PortRef => ({ rack: rid, item: iid, port: findPortId(r1, rid, iid, n) });
  return { r: r1, a: a.id, b: b.id, ia, ib: withB.id, ref };
};
const findPortId = (r: ReturnType<typeof emptyRacks>, rid: string, iid: string, n: number) => r.racks.find((k) => k.id === rid)!.items.find((i) => i.id === iid)!.ports[n].id;

describe("ports and patch cables", () => {
  it("adds numbered connectors and counts on from what is there", () => {
    const { r, a, ia } = twoBoxes();
    expect(r.racks[0].items[0].ports.map((p) => p.name).join()).toBe("Out 1,Out 2,Out 3,Out 4");
    const more = addPorts(r, a, ia, { type: "xlr", dir: "out", face: "rear", count: 2, prefix: "Out" });
    expect(more.racks[0].items[0].ports.map((p) => p.name).slice(4).join()).toBe("Out 5,Out 6");
  });
  it("connects free connectors of the same type and says why not otherwise", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    const ok = connect(r, ref(a, ia, 0), ref(b, ib, 0));
    expect(ok.id === "").toBe(false);
    expect(ok.racks.cables.length).toBe(1);
    expect(cableType(ok.racks, ok.racks.cables[0])).toBe("xlr");
    expect(connect(ok.racks, ref(a, ia, 0), ref(b, ib, 1)).error.includes("already")).toBe(true);
    expect(connect(r, ref(a, ia, 0), ref(a, ia, 0)).id).toBe("");
    const eth = patchPort(r, b, ib, ref(b, ib, 1).port, { type: "ethernet" });
    expect(connect(eth, ref(a, ia, 1), ref(b, ib, 1)).error.includes("will not join")).toBe(true);
    expect(cableOn(ok.racks, ref(b, ib, 0))!.id).toBe(ok.id);
    expect(disconnect(ok.racks, ok.id).cables.length).toBe(0);
  });
  it("drops cables when their gear or connectors go", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    const c = connect(r, ref(a, ia, 0), ref(b, ib, 0)).racks;
    expect(removePorts(c, b, ib, [ref(b, ib, 0).port]).cables.length).toBe(0);
    expect(removeItem(c, a, [ia]).cables.length).toBe(0);
    expect(removeRack(c, b).cables.length).toBe(0);
    expect(parseRacks(JSON.parse(JSON.stringify(removeItem(c, a, [ia]) && c))).cables.length).toBe(1);
    const broken = JSON.parse(JSON.stringify(c));
    broken.racks[1].items = [];
    expect(parseRacks(broken).cables.length).toBe(0);
  });
  it("flags mismatched types and two inputs or two outputs", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    const out2 = patchPort(r, b, ib, ref(b, ib, 0).port, { dir: "out" });
    const c = connect(out2, ref(a, ia, 0), ref(b, ib, 0)).racks;
    expect(cableChecks(c)[0].level).toBe("warn");
    const eth = patchPort(c, b, ib, ref(b, ib, 0).port, { type: "ethernet" });
    expect(cableChecks(eth)[0].level).toBe("error");
    expect(cableChecks(connect(r, ref(a, ia, 1), ref(b, ib, 1)).racks).length).toBe(0);
  });
  it("renumbers cables in order", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    let c = connect(r, ref(a, ia, 0), ref(b, ib, 0)).racks;
    c = connect(c, ref(a, ia, 1), ref(b, ib, 1)).racks;
    expect(renumberCables({ ...c, cables: [c.cables[1], c.cables[0]] }).cables.map((x) => x.label).join()).toBe("C1,C2");
  });
  it("keeps cables and ports through save and load", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    const c = connect(r, ref(a, ia, 2), ref(b, ib, 3)).racks;
    const back = parseRacks(JSON.parse(JSON.stringify(c)));
    expect(back.cables.length).toBe(1);
    expect(findPort(back, back.cables[0].from)!.port.name).toBe("Out 3");
    expect(findPort(back, back.cables[0].to)!.port.name).toBe("In 4");
  });
});

describe("3D scene and cable lengths", () => {
  it("places connectors across the width of the gear and on the right face", () => {
    const { r, a, ia, ref } = twoBoxes();
    const p0 = portWorld(r, ref(a, ia, 0))!;
    const p3 = portWorld(r, ref(a, ia, 3))!;
    expect(p0.pos[0] < p3.pos[0]).toBe(true);
    expect(Math.abs(p0.pos[0] + p3.pos[0] - 2 * rackX(r, a)) < 1e-9).toBe(true);
    expect(p0.out[2]).toBe(-1);
    expect(p0.pos[2] < 0.3).toBe(true);
  });
  it("sizes cables from the run with slack, up to a standard length", () => {
    expect(suggestLength(0.1)).toBe(0.5);
    expect(suggestLength(1)).toBe(1.5);
    expect(suggestLength(4.4)).toBe(5.5 > 5 ? 7.5 : 5);
    expect(suggestLength(4.2)).toBe(5);
    expect(suggestLength(120)).toBe(140);
  });
  it("makes a longer cable between racks than inside one", () => {
    const { r, a, b, ia, ib, ref } = twoBoxes();
    const between = connect(r, ref(a, ia, 0), ref(b, ib, 0)).racks;
    const rows = cableRows(between);
    expect(rows[0].run > 0.9).toBe(true);
    expect(rows[0].length >= rows[0].run).toBe(true);
    expect(rows[0].from).toBe("A / Console / Out 1");
    const route = cableRoute(between, between.cables[0])!;
    expect(routeLength(route) >= Math.hypot(...[0, 1, 2].map((k) => portWorld(between, between.cables[0].from)!.pos[k] - portWorld(between, between.cables[0].to)!.pos[k]))).toBe(true);
    expect(cableSummary(between)[0].qty).toBe(1);
    expect(cableCsv(between).split("\r\n").length).toBe(2);
  });
  it("projects the look-at point to the middle of the screen and keeps depth order", () => {
    const { r } = twoBoxes();
    const cam = fitCamera(r, 1.5);
    const pr = projector(cam, 900, 600);
    const mid = pr.project(cam.target)!;
    expect(Math.abs(mid.x - 450) < 1e-6 && Math.abs(mid.y - 300) < 1e-6).toBe(true);
    const eye = eyeOf(cam);
    const near = pr.project([eye[0] * 0.5 + cam.target[0] * 0.5, eye[1] * 0.5 + cam.target[1] * 0.5, eye[2] * 0.5 + cam.target[2] * 0.5])!;
    expect(near.z < mid.z).toBe(true);
    expect(pr.project([eye[0] * 2, eye[1] * 2, eye[2] * 2])).toBe(null);
  });
});

describe("branded rack gear", () => {
  it("has a source for every item, sensible sizes and no duplicates", () => {
    const keys = new Set<string>();
    expect(rackGear.length > 20).toBe(true);
    for (const d of rackGear) {
      expect((d.source ?? "").startsWith("https://")).toBe(true);
      expect(d.brand.length > 0 && d.name.length > 0).toBe(true);
      expect(d.ru >= 1 && d.ru <= 12).toBe(true);
      expect(d.watts >= 0 && d.watts <= 20000).toBe(true);
      expect(d.kg >= 0 && d.kg <= 100).toBe(true);
      const key = `${d.brand} ${d.name}`;
      expect(keys.has(key)).toBe(false);
      keys.add(key);
      const ports = d.ports ?? [];
      expect(ports.length <= 128).toBe(true);
      expect(new Set(ports.map((p) => p.id)).size).toBe(ports.length);
    }
  });
  it("can be added to a rack with its connectors", () => {
    const ulxd = rackGear.find((d) => d.name === "ULXD4Q")!;
    const a = addRack(emptyRacks(), "A", 12);
    const r = addItem(a.racks, a.id, ulxd);
    expect(r.racks.racks[0].items[0].ports.length).toBe(6);
    expect(r.racks.racks[0].items[0].source).toBe(ulxd.source);
    const rio = rackGear.find((d) => d.name === "Rio3224-D2")!;
    expect(rio.ru).toBe(5);
    const mixed = addItem(r.racks, a.id, rio);
    expect(mixed.id === "").toBe(false);
  });
});

describe("Barco E2 cards", () => {
  it("standard layout adds up to the maker's totals", () => {
    const d = e2Config(e2Standard.inputs, e2Standard.outputs);
    const n = (dir: string, type: string) => (d.ports ?? []).filter((p) => p.dir === dir && p.type === type).length;
    expect(n("in", "sdi")).toBe(16);
    expect(n("in", "hdmi")).toBe(12);
    expect(n("in", "displayport")).toBe(12);
    expect(n("out", "sdi")).toBe(4);
    expect(n("out", "hdmi")).toBe(13);
    expect(n("out", "displayport")).toBe(1);
    expect(new Set((d.ports ?? []).map((p) => p.id)).size).toBe(58);
  });
  it("empty slots add no connectors and fewer cards show in the note", () => {
    const d = e2Config(["hdmi"], ["dp"]);
    expect((d.ports ?? []).length).toBe(8);
    expect(d.note.includes("1 of 8 input cards")).toBe(true);
  });
});

describe("half-width gear", () => {
  const half = (name: string, ru = 1): RackDef => ({ ...def(name, ru), half: true });
  it("puts two half-width items side by side and a third above", () => {
    let { r, id } = start();
    r = addItem(r, id, half("A")).racks;
    r = addItem(r, id, half("B")).racks;
    r = addItem(r, id, half("C")).racks;
    const it = r.racks[0].items;
    expect(it.map((i) => `${i.slot}${i.side}`).join()).toBe("1L,1R,2L");
    expect(freeUnits(r.racks[0])).toBe(12 - 1.5);
  });
  it("keeps full-width gear off a half-occupied unit", () => {
    let { r, id } = start();
    r = addItem(r, id, half("A")).racks;
    expect(fits(r.racks[0], 1, 1)).toBe(false);
    expect(fits(r.racks[0], 1, 1, "", "R")).toBe(true);
    const full = addItem(r, id, def("Amp", 1));
    expect(full.racks.racks[0].items.find((i) => i.name === "Amp")?.slot).toBe(2);
  });
  it("moves across to the free half and refuses the taken one", () => {
    let { r, id } = start();
    const a = addItem(r, id, half("A"));
    const b = addItem(a.racks, id, half("B"));
    r = moveItem(b.racks, id, b.id, 1, "L");
    expect(r).toBe(b.racks);
    const c = moveItem(b.racks, id, b.id, 3, "L");
    const mv = c.racks[0].items.find((i) => i.id === b.id)!;
    expect(mv.slot).toBe(3);
    expect(mv.side).toBe("L");
  });
  it("switching an item between full and half width follows the same overlap rules", () => {
    let { r, id } = start();
    const a = addItem(r, id, half("A"));
    const b = addItem(a.racks, id, def("Amp", 1, 0, 0));
    const wide = patchItem(b.racks, id, a.id, { half: false });
    expect(wide.racks[0].items.find((i) => i.id === a.id)?.half).toBe(undefined);
    const clash = addItem(a.racks, id, half("B"), 1, "R");
    const bad = patchItem(clash.racks, id, clash.id, { half: false });
    expect(bad.racks[0].items.find((i) => i.id === clash.id)?.half).toBe(true);
  });
  it("packs and fills with half-width blanks, and survives saving", () => {
    let { r, id } = start();
    r = addItem(r, id, half("A", 2)).racks;
    r = addItem(r, id, def("Amp", 1)).racks;
    const blanked = addBlanks(r, id);
    expect(freeUnits(blanked.racks[0])).toBe(0);
    const packed = packRack(r, id).racks[0];
    expect(packed.items.map((i) => `${i.name}${i.slot}`).join()).toBe("A1,Amp3");
    const back = parseRacks(JSON.parse(JSON.stringify(blanked)));
    expect(back.racks[0].items.length).toBe(blanked.racks[0].items.length);
    expect(back.racks[0].items.find((i) => i.name === "A")?.side).toBe("L");
  });
  it("duplicates beside the original and the library lists half-width gear", () => {
    let { r, id } = start();
    const a = addItem(r, id, half("A"));
    const d = duplicateItem(a.racks, id, a.id);
    expect(d.racks.racks[0].items.map((i) => `${i.slot}${i.side}`).join()).toBe("1L,1R");
    expect(rackGear.filter((g) => g.half).length >= 5).toBe(true);
    expect(rackLibrary.some((g) => g.half)).toBe(true);
  });
});

describe("patch panels and signal flow", () => {
  const dev = (name: string, dir: "in" | "out"): RackDef => ({ ...def(name, 1), ports: [{ id: "p1", name: dir === "out" ? "Out 1" : "In 1", type: "xlr", dir, face: "rear" }] });
  const setup = () => {
    let { r, id } = start();
    const a = addItem(r, id, dev("Stage box", "out"));
    const p = addItem(a.racks, id, patchPanelDef("xlr", 24));
    const c = addItem(p.racks, id, dev("Console", "in"));
    return { r: c.racks, id, a: a.id, p: p.id, c: c.id };
  };
  const ref = (rack: string, item: string, port: string): PortRef => ({ rack, item, port });
  it("builds jacks that pass front to back and survive saving", () => {
    const d = patchPanelDef("xlr", 24);
    expect(d.ru).toBe(1);
    expect(patchPanelDef("ethernet", 48).ru).toBe(2);
    expect((d.ports ?? []).length).toBe(48);
    expect(new Set((d.ports ?? []).map((x) => x.id)).size).toBe(48);
    const { r, id, p } = setup();
    const back = parseRacks(JSON.parse(JSON.stringify(r)));
    expect(back.racks[0].items.find((i) => i.id === p)?.ports.find((x) => x.id === "f3")?.through).toBe("r3");
    expect(id.length > 0).toBe(true);
  });
  it("labels a jack on both sides and removes both sides together", () => {
    const { r, id, p } = setup();
    const l = patchPort(r, id, p, "f5", { label: "Kick" });
    const jacks = l.racks[0].items.find((i) => i.id === p)!.ports;
    expect(jacks.find((x) => x.id === "f5")?.label).toBe("Kick");
    expect(jacks.find((x) => x.id === "r5")?.label).toBe("Kick");
    const gone = removePorts(l, id, p, ["f5"]).racks[0].items.find((i) => i.id === p)!.ports;
    expect(gone.some((x) => x.id === "r5")).toBe(false);
    expect(gone.length).toBe(46);
  });
  it("traces a run through a patch panel in signal order", () => {
    const { r, id, a, p, c } = setup();
    let x = patchPort(r, id, p, "f5", { label: "Kick" });
    x = connect(x, ref(id, a, "p1"), ref(id, p, "r5")).racks;
    x = connect(x, ref(id, p, "f5"), ref(id, c, "p1")).racks;
    const flows = signalFlows(x);
    expect(flows.length).toBe(1);
    expect(flows[0].from.endsWith("Stage box / Out 1")).toBe(true);
    expect(flows[0].to.endsWith("Console / In 1")).toBe(true);
    expect(flows[0].via.length).toBe(1);
    expect(flows[0].via[0].includes("Kick")).toBe(true);
    expect(flows[0].cables.length).toBe(2);
    expect(flows[0].note).toBe("");
    // starting the other way round gives the same run
    const rev = signalFlows({ ...x, cables: [...x.cables].reverse() });
    expect(rev[0].from).toBe(flows[0].from);
    expect(flowCsv(x).split("\r\n").length).toBe(2);
  });
  it("lists panel jacks with what is plugged in, and flags a dead end", () => {
    const { r, id, a, p } = setup();
    const x = connect(patchPort(r, id, p, "f2", { label: "Snare" }), ref(id, a, "p1"), ref(id, p, "r2")).racks;
    const rows = panelRows(x);
    expect(rows.length).toBe(24);
    const row = rows.find((q) => q.jack === "2")!;
    expect(row.label).toBe("Snare");
    expect(row.rear.includes("Stage box")).toBe(true);
    expect(row.front).toBe("");
    expect(signalFlows(x)[0].note.includes("nothing behind")).toBe(true);
    expect(panelCsv(x).split("\r\n").length).toBe(25);
  });
});
