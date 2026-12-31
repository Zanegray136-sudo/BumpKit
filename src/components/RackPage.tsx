import { E2_IN_SLOTS, E2_OUT_SLOTS, e2Cards, e2Config, e2Standard, rackGear, type E2Card } from "../data/rackGear";
import { useEffect, useMemo, useRef, useState } from "react";
import LightingSidebar, { type LightingStep } from "./LightingSidebar";
import RackElevation from "./RackElevation";
import RackPatch from "./RackPatch";
import { loadSaved } from "../utils/projectFile";
import {
  addBlanks,
  addItem,
  addRack,
  cableChecks,
  duplicateItem,
  duplicateRack,
  freeUnits,
  heavyToBottom,
  itemsTopDown,
  loadRacks,
  moveItem,
  nudgeItem,
  packRack,
  patchItem,
  patchPanelDef,
  patchRack,
  portTypes,
  rackChecks,
  rackCsv,
  rackHeights,
  rackKinds,
  rackLibrary,
  rackTotals,
  removeItem,
  removeRack,
  saveRacks,
  type RackCheck,
  type RackDef,
  type PortType,
  type RackKind,
  type Racks,
} from "../utils/rack";
import { downloadRackPdf } from "../utils/rackPdf";
import { gearKey, RACK_PENDING_EVENT, takeQueued } from "../utils/rackHandoff";
import { cableCsv } from "../utils/rackCables";
import { flowCsv, panelCsv, panelRows, signalFlows } from "../utils/rackFlow";

type Tab = "racks" | "build" | "patch" | "power" | "exports";
const small = "!px-2.5 !py-1.5 text-sm";

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function RackPage() {
  const [r, setR] = useState<Racks>(() => loadRacks());
  const [tab, setTab] = useState<Tab>("racks");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [selId, setSelId] = useState("");
  const [msg, setMsg] = useState("");
  const [power, setPower] = useState({ volts: 230, breaker: 16, load: 80 });
  const [, bump] = useState(0);
  const [tipSeen, setTipSeen] = useState(() => {
    try {
      return localStorage.getItem("bumpkit-rack-tip") === "1";
    } catch {
      return false;
    }
  });
  const hist = useRef<{ past: Racks[]; future: Racks[] }>({ past: [], future: [] });
  const typing = useRef("");

  const saved = useMemo(() => loadSaved(), []);
  const showName = saved?.project.name?.trim() || "Untitled show";
  const base = showName.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "show";

  useEffect(() => saveRacks(r), [r]);

  const rack = r.racks.find((k) => k.id === activeId) ?? r.racks[0];
  const opts = { volts: power.volts, breaker: power.breaker, load: power.load / 100 };
  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg((cur) => (cur === t ? "" : cur)), 5000);
  };
  const push = () => {
    hist.current.past.push(r);
    if (hist.current.past.length > 60) hist.current.past.shift();
    hist.current.future = [];
    typing.current = "";
  };
  const commit = (next: Racks) => {
    push();
    setR(next);
  };
  /** Typing in a box makes one undo step, not one per key. */
  const edit = (next: Racks, key: string) => {
    if (typing.current !== key) {
      push();
      typing.current = key;
    }
    setR(next);
  };
  const undo = () => {
    const prev = hist.current.past.pop();
    if (!prev) return;
    hist.current.future.push(r);
    typing.current = "";
    setR(prev);
    bump((x) => x + 1);
  };
  const redo = () => {
    const next = hist.current.future.pop();
    if (!next) return;
    hist.current.past.push(r);
    typing.current = "";
    setR(next);
    bump((x) => x + 1);
  };

  const checksFor = (k: (typeof r.racks)[number]) => rackChecks(k, opts);
  const allChecks: (RackCheck & { rackId: string })[] = useMemo(
    () => [...r.racks.flatMap((k) => rackChecks(k, opts).map((c) => ({ ...c, rackId: k.id }))), ...cableChecks(r).map((c) => ({ ...c, rackId: "" }))].sort((a, b) => ({ error: 0, warn: 1, info: 2 })[a.level] - ({ error: 0, warn: 1, info: 2 })[b.level]),
    [r, power], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const totalW = r.racks.reduce((a, k) => a + rackTotals(k, opts).watts, 0);
  const totalKg = Math.round(r.racks.reduce((a, k) => a + rackTotals(k, opts).kg, 0) * 10) / 10;
  const hasItems = r.racks.some((k) => k.items.length > 0);

  const steps: LightingStep[] = [
    { id: "racks", label: "Racks", done: r.racks.length > 0 },
    { id: "build", label: "Build", done: hasItems, issue: allChecks.some((c) => c.level === "error") ? "error" : allChecks.some((c) => c.level === "warn") ? "warn" : undefined },
    { id: "patch", label: "Patch cables (3D)", done: r.cables.length > 0, issue: cableChecks(r).some((c) => c.level === "error") ? "error" : cableChecks(r).length ? "warn" : undefined },
    { id: "power", label: "Power and weight", done: hasItems && r.racks.every((k) => rackTotals(k, opts).unknownPower === 0 && rackTotals(k, opts).unknownWeight === 0) },
    { id: "exports", label: "Exports", done: false },
  ];
  const stepName = steps.find((x) => x.id === tab)?.label ?? "";
  const pick = (id: string) => {
    setTab(id as Tab);
    setMenuOpen(false);
  };

  const newRack = (ru: number) => {
    const a = addRack(r, "", ru);
    commit(a.racks);
    setActiveId(a.id);
    setSelId("");
  };
  const addGear = (def: RackDef) => {
    if (!rack) return flash("Add a rack first.");
    const a = addItem(r, rack.id, def);
    if (!a.id) return flash(`No room for ${def.ru}U in ${rack.name}. Make the rack taller or take something out.`);
    commit(a.racks);
    setSelId(a.id);
  };
  /** Gear queued by search or an example is added here, once the page is open. */
  const queuedRef = useRef<() => void>(() => {});
  queuedRef.current = () => {
    const keys = takeQueued();
    if (keys.length === 0) return;
    const all = [...rackGear, ...rackLibrary];
    let cur = r;
    let target = cur.racks[0]?.id ?? "";
    let added = 0;
    let missed = 0;
    for (const key of keys) {
      if (key.startsWith("#rack|")) {
        const [, name, ru] = key.split("|");
        const a = addRack(cur, name, Number(ru) || 12);
        cur = a.racks;
        target = a.id;
        continue;
      }
      if (!target) {
        const a = addRack(cur, "", 12);
        cur = a.racks;
        target = a.id;
      }
      const def = all.find((d) => gearKey(d) === key);
      if (!def) {
        missed++;
        continue;
      }
      const a = addItem(cur, target, def);
      if (a.id) {
        cur = a.racks;
        added++;
      } else missed++;
    }
    commit(cur);
    setActiveId(target);
    setSelId("");
    setTab("build");
    flash(missed ? `Added ${added}. ${missed} would not fit or was not found.` : `Added ${added} item${added === 1 ? "" : "s"} to the rack.`);
  };
  useEffect(() => {
    const run = () => queuedRef.current();
    run();
    window.addEventListener(RACK_PENDING_EVENT, run);
    return () => window.removeEventListener(RACK_PENDING_EVENT, run);
  }, []);

  /** Ctrl+Z / Ctrl+Y, Delete and Ctrl+D act on the selected item (not while typing in a box). */
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z") (e.preventDefault(), e.shiftKey ? redo() : undo());
    else if (mod && k === "y") (e.preventDefault(), redo());
    else if (mod && k === "d" && rack && selId) {
      e.preventDefault();
      const d = duplicateItem(r, rack.id, selId);
      if (d.id) (commit(d.racks), setSelId(d.id));
      else flash("No room to duplicate that.");
    } else if ((k === "delete" || k === "backspace") && rack && selId && tab === "build") {
      e.preventDefault();
      commit(removeItem(r, rack.id, [selId]));
      setSelId("");
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const sel = rack?.items.find((i) => i.id === selId);

  const checksPanel = (list: (RackCheck & { rackId?: string })[]) => (
    <div className="panel !p-3">
      <h2 className="panel-title">Checks{list.length > 0 && ` (${list.length})`}</h2>
      {r.racks.length === 0 ? (
        <p className="text-xs text-zinc-500">Add a rack to start.</p>
      ) : list.length === 0 ? (
        <p className="text-xs text-emerald-400">Nothing to flag.</p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {list.map((c, i) => (
            <li key={i}>
              <button
                type="button"
                className="flex w-full gap-2 text-left hover:text-zinc-50"
                onClick={() => {
                  if (c.rackId) setActiveId(c.rackId);
                  setTab("build");
                  if (c.ids[0]) setSelId(c.ids[0]);
                }}
              >
                <span className={c.level === "error" ? "text-red-400" : c.level === "warn" ? "text-amber-400" : "text-zinc-500"} aria-hidden="true">
                  ●
                </span>
                <span className="text-zinc-300">{c.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  // ------------------------------------------------------------ steps

  const racksStep = (
    <section className="panel !p-3" aria-label="Racks">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="panel-title !mb-0">Your racks</h2>
        <span className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
          Add a
          {[8, 12, 16, 24].map((n) => (
            <button key={n} type="button" className="btn !px-2 !py-1 text-xs" onClick={() => newRack(n)}>
              {n}U
            </button>
          ))}
          <select className="input !w-auto !py-1 text-xs" aria-label="Add a rack of another height" value="" onChange={(e) => e.target.value && newRack(Number(e.target.value))}>
            <option value="">other…</option>
            {rackHeights.map((n) => (
              <option key={n} value={n}>
                {n}U
              </option>
            ))}
          </select>
        </span>
      </div>
      {r.racks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">No racks yet. Add one above, then fill it on the Build step.</p>
      ) : (
        <ul className="space-y-2">
          {r.racks.map((k) => {
            const t = rackTotals(k, opts);
            return (
              <li key={k.id} className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                <label className="text-xs text-zinc-400">
                  Name
                  <input className="input mt-0.5 !w-44" aria-label="Rack name" value={k.name} onChange={(e) => edit(patchRack(r, k.id, { name: e.target.value }), `n${k.id}`)} />
                </label>
                <label className="text-xs text-zinc-400">
                  Height
                  <select className="input mt-0.5 !w-24" aria-label={`${k.name} height`} value={k.ru} onChange={(e) => commit(patchRack(r, k.id, { ru: Number(e.target.value) }))}>
                    {[...new Set([...rackHeights, k.ru])].sort((a, b) => a - b).map((n) => (
                      <option key={n} value={n}>
                        {n}U
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-zinc-400">
                  Empty case kg
                  <input className="input mt-0.5 !w-24" type="number" min={0} aria-label={`${k.name} empty weight in kg`} value={k.caseKg || ""} onChange={(e) => edit(patchRack(r, k.id, { caseKg: Number(e.target.value) || 0 }), `c${k.id}`)} />
                </label>
                <label className="text-xs text-zinc-400">
                  Weight limit kg
                  <input className="input mt-0.5 !w-24" type="number" min={0} placeholder="none" aria-label={`${k.name} weight limit in kg`} value={k.maxKg || ""} onChange={(e) => edit(patchRack(r, k.id, { maxKg: Number(e.target.value) || 0 }), `m${k.id}`)} />
                </label>
                <p className="text-xs text-zinc-500">
                  {t.items} item{t.items === 1 ? "" : "s"}, {t.usedRu} of {k.ru}U used
                </p>
                <span className="ml-auto flex gap-1">
                  <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => (setActiveId(k.id), setSelId(""), setTab("build"))}>
                    Open
                  </button>
                  <button
                    type="button"
                    className="btn !px-2 !py-1 text-xs"
                    onClick={() => {
                      const d = duplicateRack(r, k.id);
                      commit(d.racks);
                      setActiveId(d.id);
                    }}
                  >
                    Duplicate
                  </button>
                  <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => (commit(removeRack(r, k.id)), flash(`Deleted ${k.name}. Undo brings it back.`))}>
                    Delete
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const buildStep = !rack ? (
    <section className="panel !p-6 text-center" aria-label="Build">
      <p className="text-sm text-zinc-400">Add a rack on the Racks step first.</p>
      <button type="button" className="btn-primary mt-3" onClick={() => newRack(12)}>
        Add a 12U rack
      </button>
    </section>
  ) : (
    <div className="grid gap-3 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
      <GearLibrary gear={r.gear} onAdd={addGear} onSave={(d) => commit({ ...r, gear: [...r.gear, d] })} onForget={(i) => commit({ ...r, gear: r.gear.filter((_, n) => n !== i) })} />
      <section className="panel min-w-0 !p-3" aria-label={rack.name}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <select className="input !w-auto" aria-label="Rack" value={rack.id} onChange={(e) => (setActiveId(e.target.value), setSelId(""))}>
            {r.racks.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.ru}U)
              </option>
            ))}
          </select>
          <span className="text-xs text-zinc-500">
            {rack.ru - freeUnits(rack)} of {rack.ru}U used
          </span>
          <span className="ml-auto flex flex-wrap gap-1">
            <button type="button" className="btn !px-2 !py-1 text-xs" disabled={rack.items.length < 2} onClick={() => commit(heavyToBottom(r, rack.id))} title="Stack everything from the bottom with the heaviest lowest">
              Heavy to bottom
            </button>
            <button type="button" className="btn !px-2 !py-1 text-xs" disabled={rack.items.length === 0 || freeUnits(rack) === 0} onClick={() => commit(packRack(r, rack.id))} title="Slide everything down so there are no gaps">
              Close gaps
            </button>
            <button type="button" className="btn !px-2 !py-1 text-xs" disabled={freeUnits(rack) === 0} onClick={() => commit(addBlanks(r, rack.id))} title="Fill every open unit with blanking panels">
              Fill with blanks
            </button>
          </span>
        </div>
        <RackElevation
          rack={rack}
          selId={selId}
          onSelect={setSelId}
          onMove={(id, slot, side) => commit(moveItem(r, rack.id, id, slot, side))}
          onNudge={(id, dir) => commit(nudgeItem(r, rack.id, id, dir))}
        />
        <p className="mt-2 text-center text-xs text-zinc-500">Drag gear up or down, or across to the other half for half-width gear. With an item selected, the up and down arrow keys move it one unit. Unit 1 is the bottom.</p>
      </section>
      <div className="space-y-3 lg:col-span-2 xl:col-span-1">
        <div className="panel !p-3">
          <h2 className="panel-title">{sel ? "Selected item" : "Items"}</h2>
          {sel ? (
            <div className="space-y-2 text-sm">
              <label className="block text-xs text-zinc-400">
                Name
                <input className="input mt-0.5 w-full" value={sel.name} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { name: e.target.value }), `in${sel.id}`)} />
              </label>
              <label className="block text-xs text-zinc-400">
                Brand
                <input className="input mt-0.5 w-full" value={sel.brand} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { brand: e.target.value }), `ib${sel.id}`)} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-zinc-400">
                  Height U
                  <input className="input mt-0.5 w-full" type="number" min={1} max={rack.ru} value={sel.ru} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { ru: Number(e.target.value) || 1 }), `ir${sel.id}`)} />
                </label>
                <label className="text-xs text-zinc-400">
                  Bottom unit
                  <input className="input mt-0.5 w-full" type="number" min={1} max={rack.ru} value={sel.slot} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { slot: Number(e.target.value) || 1 }), `is${sel.id}`)} />
                </label>
                <label className="text-xs text-zinc-400">
                  Width
                  <select className="input mt-0.5 w-full" value={sel.half ? (sel.side === "R" ? "R" : "L") : "F"} onChange={(e) => commit(e.target.value === "F" ? patchItem(r, rack.id, sel.id, { half: false }) : patchItem(r, rack.id, sel.id, { half: true, side: e.target.value as "L" | "R" }))}>
                    <option value="F">Full width</option>
                    <option value="L">Half, left</option>
                    <option value="R">Half, right</option>
                  </select>
                </label>
                <label className="text-xs text-zinc-400">
                  Watts
                  <input className="input mt-0.5 w-full" type="number" min={0} value={sel.watts || ""} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { watts: Number(e.target.value) || 0 }), `iw${sel.id}`)} />
                </label>
                <label className="text-xs text-zinc-400">
                  Weight kg
                  <input className="input mt-0.5 w-full" type="number" min={0} step={0.1} value={sel.kg || ""} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { kg: Number(e.target.value) || 0 }), `ik${sel.id}`)} />
                </label>
              </div>
              <label className="block text-xs text-zinc-400">
                Type
                <select className="input mt-0.5 w-full" value={sel.kind} onChange={(e) => commit(patchItem(r, rack.id, sel.id, { kind: e.target.value as RackKind }))}>
                  {rackKinds.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-zinc-400">
                Notes
                <input className="input mt-0.5 w-full" value={sel.note} onChange={(e) => edit(patchItem(r, rack.id, sel.id, { note: e.target.value }), `ip${sel.id}`)} />
              </label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => commit(nudgeItem(r, rack.id, sel.id, 1))}>
                  ▲ Up
                </button>
                <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => commit(nudgeItem(r, rack.id, sel.id, -1))}>
                  ▼ Down
                </button>
                <button
                  type="button"
                  className="btn !px-2 !py-1 text-xs"
                  onClick={() => {
                    const d = duplicateItem(r, rack.id, sel.id);
                    if (!d.id) return flash("No room for another one in this rack.");
                    commit(d.racks);
                    setSelId(d.id);
                  }}
                >
                  Duplicate
                </button>
                <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => (commit({ ...r, gear: [...r.gear, { name: sel.name, brand: sel.brand, ru: sel.ru, watts: sel.watts, kg: sel.kg, kind: sel.kind, note: sel.note }] }), flash("Saved to My gear."))}>
                  Save to my gear
                </button>
                <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => (commit(removeItem(r, rack.id, [sel.id])), setSelId(""))}>
                  Remove
                </button>
              </div>
            </div>
          ) : rack.items.length === 0 ? (
            <p className="text-xs text-zinc-500">Add gear from the list on the left.</p>
          ) : (
            <ul className="space-y-0.5 text-xs">
              {itemsTopDown(rack).map((i) => (
                <li key={i.id}>
                  <button type="button" className="flex w-full justify-between gap-2 rounded px-1 py-0.5 text-left hover:bg-zinc-800" onClick={() => setSelId(i.id)}>
                    <span className="truncate text-zinc-200">{i.name || "Unnamed"}</span>
                    <span className="shrink-0 text-zinc-500">{i.ru > 1 ? `${i.slot}-${i.slot + i.ru - 1}` : i.slot}{i.half ? (i.side === "R" ? " R" : " L") : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {checksPanel(checksFor(rack).map((c) => ({ ...c, rackId: rack.id })))}
      </div>
    </div>
  );

  const patchStep = (
    <RackPatch
      r={r}
      commit={commit}
      edit={edit}
      flash={flash}
      selRack={rack?.id ?? ""}
      selItem={selId}
      onSelectItem={(rid, iid) => (setActiveId(rid), setSelId(iid))}
      checks={cableChecks(r)}
    />
  );

  const powerStep = (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_16rem]">
      <section className="panel min-w-0 space-y-4 !p-3" aria-label="Power and weight">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-zinc-400">
            Mains volts
            <input className="input mt-0.5 !w-24" type="number" min={100} max={480} value={power.volts} onChange={(e) => setPower({ ...power, volts: Math.max(100, Number(e.target.value) || 230) })} />
          </label>
          <label className="text-xs text-zinc-400">
            Supply amps
            <input className="input mt-0.5 !w-24" type="number" min={1} value={power.breaker} onChange={(e) => setPower({ ...power, breaker: Math.max(1, Number(e.target.value) || 16) })} />
          </label>
          <label className="text-xs text-zinc-400">
            Use up to %
            <input className="input mt-0.5 !w-24" type="number" min={10} max={100} value={power.load} onChange={(e) => setPower({ ...power, load: Math.max(10, Math.min(100, Number(e.target.value) || 80)) })} />
          </label>
          <p className="text-xs text-zinc-500">The supply is what feeds each rack, a 16 A or 32 A socket for example.</p>
        </div>
        {r.racks.length === 0 ? (
          <p className="text-xs text-zinc-500">Add racks on the Racks step.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                  <th className="px-3 py-2 font-medium">Rack</th>
                  <th className="px-2 py-2 text-right font-medium">Used U</th>
                  <th className="px-2 py-2 text-right font-medium">Watts</th>
                  <th className="px-2 py-2 text-right font-medium">Amps</th>
                  <th className="px-2 py-2 text-right font-medium">Supplies</th>
                  <th className="px-2 py-2 text-right font-medium">Heat BTU/h</th>
                  <th className="px-2 py-2 text-right font-medium">Gear kg</th>
                  <th className="px-2 py-2 text-right font-medium">Total kg</th>
                  <th className="px-2 py-2 font-medium">Missing</th>
                </tr>
              </thead>
              <tbody>
                {r.racks.map((k) => {
                  const t = rackTotals(k, opts);
                  const need = Math.max(t.watts > 0 ? 1 : 0, Math.ceil(t.amps / (power.breaker * (power.load / 100)) - 1e-9));
                  return (
                    <tr key={k.id} className="border-b border-zinc-800/60 last:border-0">
                      <td className="px-3 py-1.5 text-zinc-200">{k.name}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {t.usedRu}/{k.ru}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{t.watts}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{t.amps}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{need}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{t.btu}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{t.gearKg}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{t.kg}</td>
                      <td className="px-2 py-1.5 text-xs text-zinc-500">{[t.unknownPower ? `${t.unknownPower} no watts` : "", t.unknownWeight ? `${t.unknownWeight} no weight` : ""].filter(Boolean).join(", ")}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-zinc-700 font-medium">
                  <td className="px-3 py-1.5">Total</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{r.racks.reduce((a, k) => a + rackTotals(k, opts).usedRu, 0)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{totalW}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{Math.round((totalW / power.volts) * 10) / 10}</td>
                  <td />
                  <td className="px-2 py-1.5 text-right tabular-nums">{Math.round(totalW * 3.412)}</td>
                  <td />
                  <td className="px-2 py-1.5 text-right tabular-nums">{totalKg}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-zinc-500">Watts are what the gear draws, taken from what you enter for each item. Heat is watts × 3.412. Gear with no watts listed counts as zero, so fill those in from the maker&apos;s sheet.</p>
      </section>
      <aside aria-label="Checks">{checksPanel(allChecks)}</aside>
    </div>
  );

  const exportRow = (title: string, blurb: string, disabled: boolean, run: () => void) => (
    <li key={title} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-zinc-100">{title}</h3>
        <p className="text-xs text-zinc-500">{blurb}</p>
      </div>
      <button type="button" className="btn !px-3 !py-1.5 text-sm" disabled={disabled} onClick={run}>
        Download
      </button>
    </li>
  );

  const flows = signalFlows(r);
  const exportsStep = (
    <section className="panel !p-3" aria-label="Exports">
      <p className="mb-3 text-sm text-zinc-400">Everything here is made from what is in your racks now. Nothing leaves your browser.</p>
      <ul className="space-y-2">
        {exportRow("PDF pack", "One page for each rack with a drawing to scale and the item list, then the power and weight table and a packing summary.", !hasItems, () => void downloadRackPdf(r, showName, base, opts))}
        {exportRow("Cable list (CSV)", "Every patch cable with where it goes, its type and the length to cut or pack.", r.cables.length === 0, () => download(cableCsv(r), `${base}-rack-cables`))}
        {exportRow("Signal flow (CSV)", "Every run from where it starts to where it ends, with the patch panel jacks and cables it passes through.", r.cables.length === 0, () => download(flowCsv(r), `${base}-signal-flow`))}
        {exportRow("Patch panel labels (CSV)", "Each jack on every patch panel with its label and what is plugged into the front and the back. For printing labels.", panelRows(r).length === 0, () => download(panelCsv(r), `${base}-patch-panels`))}
        {exportRow("Rack list (CSV)", "Every item in every rack from the top down, with its units, watts and weight.", !hasItems, () => download(rackCsv(r), `${base}-racks`))}
      </ul>
      {flows.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-medium text-zinc-100">Signal flow ({flows.length} run{flows.length === 1 ? "" : "s"})</h3>
          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr>
                  <th className="px-2 py-1.5">#</th>
                  <th className="px-2 py-1.5">From</th>
                  <th className="px-2 py-1.5">Via</th>
                  <th className="px-2 py-1.5">To</th>
                  <th className="px-2 py-1.5">Check</th>
                </tr>
              </thead>
              <tbody>
                {flows.slice(0, 60).map((f) => (
                  <tr key={f.n} className="border-t border-zinc-800 align-top">
                    <td className="px-2 py-1.5 tabular-nums text-zinc-500">{f.n}</td>
                    <td className="px-2 py-1.5 text-zinc-200">{f.from}</td>
                    <td className="px-2 py-1.5 text-zinc-400">{f.via.join(" > ") || "direct"}</td>
                    <td className="px-2 py-1.5 text-zinc-200">{f.to}</td>
                    <td className="px-2 py-1.5 text-amber-400">{f.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {flows.length > 60 && <p className="mt-1 text-xs text-zinc-500">Showing the first 60. The downloads have all of them.</p>}
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500">The Gear list page can add everything in your racks too: open it and use Add from racks.</p>
    </section>
  );

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <div className="sticky top-0 hidden h-screen w-56 shrink-0 self-start lg:block">
        <LightingSidebar steps={steps} current={tab} onSelect={pick} title="Rack builder" label="Rack builder steps" />
      </div>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Steps">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label="Close the steps menu" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 max-w-[80vw] shadow-2xl">
            <LightingSidebar steps={steps} current={tab} onSelect={pick} title="Rack builder" label="Rack builder steps" />
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-900/95 backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
            <button type="button" className="btn !px-2.5 !py-1.5 text-sm lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open the steps menu">
              ☰ Steps
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-zinc-50">{stepName}</h1>
              <p className="truncate text-xs text-zinc-400">{showName}</p>
            </div>
            <dl className="ml-auto hidden flex-wrap gap-x-5 gap-y-1 text-xs sm:flex" aria-label="Totals">
              {[
                ["Racks", String(r.racks.length)],
                ["Items", String(r.racks.reduce((a, k) => a + k.items.length, 0))],
                ["Power", `${Math.round(totalW / 10) / 100} kW`],
                ["Weight", `${totalKg} kg`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-medium text-zinc-100">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 px-4 py-2 sm:px-6">
            <button type="button" className={`btn ${small}`} disabled={hist.current.past.length === 0} onClick={undo}>
              ↶ Undo
            </button>
            <button type="button" className={`btn ${small}`} disabled={hist.current.future.length === 0} onClick={redo}>
              Redo ↷
            </button>
            {msg && (
              <p className="ml-auto rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300" role="status">
                {msg}
              </p>
            )}
          </div>
        </header>
        <main className="space-y-3 px-4 py-4 sm:px-6">
          {!tipSeen && (
            <p className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-100" role="note">
              <span>Quick tips: press Ctrl+K to search any product and add it. Click gear in the list to add it. Ctrl+Z undoes, Ctrl+D duplicates and Delete removes the selected item. Star gear to keep it at the top.</span>
              <button
                type="button"
                className="btn ml-auto !px-2 !py-1 text-xs"
                onClick={() => {
                  setTipSeen(true);
                  try {
                    localStorage.setItem("bumpkit-rack-tip", "1");
                  } catch {
                    /* shown again next time */
                  }
                }}
              >
                Got it
              </button>
            </p>
          )}
          {tab === "racks" ? racksStep : tab === "build" ? buildStep : tab === "patch" ? patchStep : tab === "power" ? powerStep : exportsStep}
        </main>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ gear library

const readList = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const writeList = (key: string, v: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* not kept */
  }
};

function GearLibrary({ gear, onAdd: addToRack, onSave, onForget }: { gear: RackDef[]; onAdd: (d: RackDef) => void; onSave: (d: RackDef) => void; onForget: (i: number) => void }) {
  const [q, setQ] = useState("");
  const [favs, setFavs] = useState(() => readList("bumpkit-rack-favs"));
  const [recent, setRecent] = useState(() => readList("bumpkit-rack-recent"));
  const onAdd = (d: RackDef) => {
    addToRack(d);
    const next = [gearKey(d), ...recent.filter((k) => k !== gearKey(d))].slice(0, 8);
    setRecent(next);
    writeList("bumpkit-rack-recent", next);
  };
  const toggleFav = (d: RackDef) => {
    const k = gearKey(d);
    const next = favs.includes(k) ? favs.filter((x) => x !== k) : [k, ...favs];
    setFavs(next);
    writeList("bumpkit-rack-favs", next);
  };
  const [kind, setKind] = useState<"all" | RackKind>("all");
  const blank = { name: "", brand: "", ru: 1, watts: 0, kg: 0, kind: "other" as RackKind, note: "", half: false };
  const [f, setF] = useState(blank);
  const [pp, setPp] = useState<{ type: PortType; count: number }>({ type: "xlr", count: 24 });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (d: RackDef) => (kind === "all" || d.kind === kind) && words.every((w) => `${d.name} ${d.brand}`.toLowerCase().includes(w));
  const searching = words.length > 0 || kind !== "all";
  const everything = [...rackGear, ...rackLibrary];
  const categories = rackKinds
    .map((k) => {
      const items = everything.filter((d) => d.kind === k.id && match(d));
      const brands = [...new Set(items.filter((d) => d.source).map((d) => d.brand))].sort((a, b) => a.localeCompare(b));
      return { k, brands, items, generic: items.filter((d) => !d.source) };
    })
    .filter((c) => c.items.length > 0);
  const mine = gear.map((d, i) => ({ d, i })).filter((x) => match(x.d));
  const row = (d: RackDef, key: string, forget?: () => void, grouped = false) => (
    <li key={key} className="flex items-center gap-1">
      <button type="button" className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-sm hover:bg-zinc-800" onClick={() => onAdd(d)} title={`Add ${d.name}`}>
        <span className="truncate text-zinc-200">{d.brand && !grouped ? `${d.brand} ${d.name}` : d.name}</span>
        <span className="shrink-0 text-xs text-zinc-500">{d.half ? "½ " : ""}{d.ru}U</span>
      </button>
      <button type="button" className={`px-1 text-xs ${favs.includes(gearKey(d)) ? "text-yellow-300" : "text-zinc-600 hover:text-zinc-200"}`} aria-pressed={favs.includes(gearKey(d))} aria-label={`${favs.includes(gearKey(d)) ? "Remove" : "Add"} ${d.name} ${favs.includes(gearKey(d)) ? "from" : "to"} favourites`} title="Favourite" onClick={() => toggleFav(d)}>
        {favs.includes(gearKey(d)) ? "★" : "☆"}
      </button>
      {d.source && (
        <a className="px-1 text-xs text-zinc-500 hover:text-zinc-100" href={d.source} target="_blank" rel="noreferrer" aria-label={`Maker's figures for ${d.name}`} title="Where these figures came from">
          ⓘ
        </a>
      )}
      {forget && (
        <button type="button" className="px-1 text-xs text-zinc-500 hover:text-zinc-100" aria-label={`Remove ${d.name} from my gear`} onClick={forget}>
          ✕
        </button>
      )}
    </li>
  );
  const [e2In, setE2In] = useState<E2Card[]>(e2Standard.inputs);
  const [e2Out, setE2Out] = useState<E2Card[]>(e2Standard.outputs);
  const e2Pick = (list: E2Card[], set: (c: E2Card[]) => void, label: string, n: number) => (
    <div className="space-y-1">
      {Array.from({ length: n }, (_, i) => (
        <label key={i} className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="w-14 shrink-0">{label} {i + 1}</span>
          <select className="input min-w-0 flex-1 !py-1" aria-label={`${label} card ${i + 1}`} value={list[i] ?? "none"} onChange={(e) => set(Array.from({ length: n }, (_, k) => (k === i ? (e.target.value as E2Card) : list[k] ?? "none")))}>
            {e2Cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
  const valid = f.name.trim().length > 0 && f.ru >= 1;
  return (
    <aside className="panel flex min-h-0 flex-col gap-3 !p-3" aria-label="Gear">
      <h2 className="panel-title">Add gear</h2>
      <input className="input w-full" type="search" placeholder="Search gear" aria-label="Search gear" value={q} onChange={(e) => setQ(e.target.value)} />
      <select className="input w-full" aria-label="Type of gear" value={kind} onChange={(e) => setKind(e.target.value as "all" | RackKind)}>
        <option value="all">All types</option>
        {rackKinds.map((k) => (
          <option key={k.id} value={k.id}>
            {k.label}
          </option>
        ))}
      </select>
      <div className="min-h-0 space-y-2 overflow-y-auto pr-1" style={{ maxHeight: "50vh" }}>
        {[
          ["Favourites", favs],
          ["Recent", recent.filter((k) => !favs.includes(k))],
        ].map(([title, keys]) => {
          const list = (keys as string[]).map((k) => everything.find((d) => gearKey(d) === k)).filter((d): d is RackDef => !!d && match(d));
          return list.length === 0 ? null : (
            <section key={title as string}>
              <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">{title as string}</h3>
              <ul>{list.map((d) => row(d, `${title} ${gearKey(d)}`))}</ul>
            </section>
          );
        })}
        {mine.length > 0 && (
          <section>
            <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">My gear</h3>
            <ul>{mine.map((x) => row(x.d, `m${x.i}`, () => onForget(x.i)))}</ul>
          </section>
        )}
        {categories.length === 0 && <p className="text-sm text-zinc-500">Nothing matches. Add your own below.</p>}
        {categories.map((c) => (
          <details key={c.k.id} open={searching} className="rounded-lg border border-zinc-800">
            <summary className="flex cursor-pointer items-center justify-between px-2 py-1.5 text-sm font-medium text-zinc-200">
              <span>{c.k.label}</span>
              <span className="text-xs font-normal text-zinc-500">{c.items.length}</span>
            </summary>
            <div className="space-y-1.5 px-1.5 pb-1.5">
              {c.brands.map((b) => (
                <section key={b}>
                  <h4 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{b}</h4>
                  <ul>{c.items.filter((d) => d.source && d.brand === b).map((d) => row(d, `${b} ${d.name}`, undefined, true))}</ul>
                </section>
              ))}
              {c.generic.length > 0 && (
                <section>
                  <h4 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Generic</h4>
                  <ul>{c.generic.map((d) => row(d, `g ${d.name}`))}</ul>
                </section>
              )}
            </div>
          </details>
        ))}
      </div>
      <details className="rounded-lg border border-zinc-800 p-2">
        <summary className="cursor-pointer text-sm text-zinc-300">Barco E2 Gen 2 cards</summary>
        <div className="mt-2 space-y-2">
          <p className="text-xs text-zinc-500">Pick the input and output cards fitted. Each card's connectors appear on the back for patching.</p>
          {e2Pick(e2In, setE2In, "Input", E2_IN_SLOTS)}
          {e2Pick(e2Out, setE2Out, "Output", E2_OUT_SLOTS)}
          <div className="flex gap-2">
            <button type="button" className="btn-primary flex-1 !py-1.5 text-sm" onClick={() => onAdd(e2Config(e2In, e2Out))}>
              Add E2 to rack
            </button>
            <button type="button" className="btn flex-1 !py-1.5 text-sm" onClick={() => (setE2In(e2Standard.inputs), setE2Out(e2Standard.outputs))}>
              Full layout
            </button>
          </div>
        </div>
      </details>
      <details className="rounded-lg border border-zinc-800 p-2">
        <summary className="cursor-pointer text-sm text-zinc-300">Add your own</summary>
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-zinc-800 p-2">
          <p className="w-full text-xs text-zinc-400">Labelled patch panel</p>
          <label className="text-xs text-zinc-400">
            Connector
            <select className="input mt-0.5" value={pp.type} onChange={(e) => setPp({ ...pp, type: e.target.value as PortType })}>
              {portTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-zinc-400">
            Jacks
            <input className="input mt-0.5 !w-20" type="number" min={1} max={64} value={pp.count} onChange={(e) => setPp({ ...pp, count: Math.max(1, Math.min(64, Number(e.target.value) || 1)) })} />
          </label>
          <button type="button" className="btn !py-1.5 text-sm" onClick={() => onAdd(patchPanelDef(pp.type, pp.count))}>
            Add panel
          </button>
        </div>
        <div className="mt-2 space-y-2">
          <input className="input w-full" placeholder="Name" aria-label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className="input w-full" placeholder="Brand (optional)" aria-label="Brand" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-zinc-400">
              Height U
              <input className="input mt-0.5 w-full" type="number" min={1} max={42} value={f.ru} onChange={(e) => setF({ ...f, ru: Math.max(1, Math.min(42, Number(e.target.value) || 1)) })} />
            </label>
            <label className="text-xs text-zinc-400">
              Watts
              <input className="input mt-0.5 w-full" type="number" min={0} value={f.watts || ""} onChange={(e) => setF({ ...f, watts: Number(e.target.value) || 0 })} />
            </label>
            <label className="text-xs text-zinc-400">
              Kg
              <input className="input mt-0.5 w-full" type="number" min={0} step={0.1} value={f.kg || ""} onChange={(e) => setF({ ...f, kg: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <input type="checkbox" checked={f.half} onChange={(e) => setF({ ...f, half: e.target.checked })} />
            Half-width (two fit side by side)
          </label>
          <select className="input w-full" aria-label="Type" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as RackKind })}>
            {rackKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="button" className="btn-primary flex-1 !py-1.5 text-sm" disabled={!valid} onClick={() => onAdd(f)}>
              Add to rack
            </button>
            <button type="button" className="btn flex-1 !py-1.5 text-sm" disabled={!valid} onClick={() => (onSave(f), setF(blank))} title="Keep it in My gear so you can add it again">
              Save to my gear
            </button>
          </div>
        </div>
      </details>
    </aside>
  );
}
