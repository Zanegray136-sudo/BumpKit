import { describe, it, expect } from "vitest";
import { addBlanks, addItem, addRack, duplicateItem, duplicateRack, emptyRacks, fits, freeUnits, heavyToBottom, moveItem, nudgeItem, packRack, parseRacks, patchItem, patchRack, rackChecks, rackCsv, rackLibrary, rackSummary, rackTotals, removeItem, removeRack, type RackDef } from "../src/utils/rack";
import { cleanShow } from "../src/utils/show";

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
