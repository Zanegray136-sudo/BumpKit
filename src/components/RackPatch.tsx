import { useMemo, useState } from "react";
import Rack3D from "./Rack3D";
import RackPatch2D from "./RackPatch2D";
import {
  addPorts,
  cableOn,
  cableType,
  compatible,
  connect,
  disconnect,
  findPort,
  patchCable,
  patchPort,
  portTypes,
  removePorts,
  renumberCables,
  type PortDir,
  type PortRef,
  type PortType,
  type RackCheck,
  type Racks,
} from "../utils/rack";
import { cableRows } from "../utils/rackCables";

type Props = {
  r: Racks;
  commit: (n: Racks) => void;
  edit: (n: Racks, key: string) => void;
  flash: (t: string) => void;
  selRack: string;
  selItem: string;
  onSelectItem: (rack: string, item: string) => void;
  checks: RackCheck[];
};

const refKey = (x: PortRef) => `${x.rack}|${x.item}|${x.port}`;
const dirLabel: Record<PortDir, string> = { in: "In", out: "Out", io: "In/out" };

/** The 3D view with the patch cables, and the lists beside it for connectors and cables. */
export default function RackPatch({ r, commit, edit, flash, selRack, selItem, onSelectItem, checks }: Props) {
  const [pending, setPending] = useState<PortRef | null>(null);
  const [selCable, setSelCable] = useState("");
  const [spec, setSpec] = useState({ type: "xlr" as PortType, dir: "io" as PortDir, face: "rear" as "front" | "rear", count: 8, prefix: "" });
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const [face2d, setFace2d] = useState<"front" | "rear">("rear");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const item = r.racks.find((k) => k.id === selRack)?.items.find((i) => i.id === selItem);
  const rows = useMemo(() => cableRows(r), [r]);

  const free = useMemo(() => r.racks.flatMap((k) => k.items.flatMap((i) => i.ports.filter((p) => !cableOn(r, { rack: k.id, item: i.id, port: p.id })).map((p) => ({ key: refKey({ rack: k.id, item: i.id, port: p.id }), ref: { rack: k.id, item: i.id, port: p.id }, group: `${k.name} / ${i.name || "Unnamed"}`, name: `${p.name || "port"} (${dirLabel[p.dir]}, ${p.face})`, type: p.type }))) ), [r]);
  const fromPort = free.find((x) => x.key === from);
  const toChoices = free.filter((x) => x.key !== from && (!fromPort || compatible(fromPort.type, x.type)));

  const join = (a: PortRef, b: PortRef) => {
    const res = connect(r, a, b);
    if (!res.id) return flash(res.error);
    commit(res.racks);
    setSelCable(res.id);
    setPending(null);
    const label = res.racks.cables.find((c) => c.id === res.id)?.label;
    flash(`${label} added.`);
  };
  const onPickPort = (ref: PortRef) => {
    onSelectItem(ref.rack, ref.item);
    if (!pending) {
      const existing = cableOn(r, ref);
      if (existing) return setSelCable(existing.id);
      return setPending(ref);
    }
    if (refKey(pending) === refKey(ref)) return setPending(null);
    join(pending, ref);
  };

  const selectOptions = (list: typeof free, skip = "") => {
    const groups = [...new Set(list.map((x) => x.group))];
    return groups.map((g) => (
      <optgroup key={g} label={g}>
        {list.filter((x) => x.group === g && x.key !== skip).map((x) => (
          <option key={x.key} value={x.key}>
            {x.name}
          </option>
        ))}
      </optgroup>
    ));
  };

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <section className="panel min-w-0 !p-3" aria-label="3D view">
        {r.racks.length === 0 ? (
          <p className="p-6 text-center text-sm text-zinc-400">Add a rack and some gear first. Then give the gear connectors and run cables between them here.</p>
        ) : (
          <>
            {pending && (
              <p className="mb-2 rounded-md border border-blue-500/50 bg-blue-500/10 px-3 py-1.5 text-sm text-blue-200" role="status">
                Now click the connector to join it to. {findPort(r, pending)?.item.name} {findPort(r, pending)?.port.name} is selected.{" "}
                <button type="button" className="underline" onClick={() => setPending(null)}>
                  Cancel
                </button>
              </p>
            )}
            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="View">
              {(["3d", "2d"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} className={`rounded-md border px-2.5 py-1 ${mode === m ? "border-blue-500 bg-blue-500/20 text-blue-100" : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"}`} onClick={() => setMode(m)}>
                  {m === "3d" ? "3D" : "2D"}
                </button>
              ))}
              {mode === "2d" && (
                <>
                  <span className="ml-2 text-zinc-500">Side</span>
                  {(["front", "rear"] as const).map((f) => (
                    <button key={f} type="button" aria-pressed={face2d === f} className={`rounded-md border px-2.5 py-1 ${face2d === f ? "border-blue-500 bg-blue-500/20 text-blue-100" : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"}`} onClick={() => setFace2d(f)}>
                      {f === "front" ? "Front" : "Back"}
                    </button>
                  ))}
                </>
              )}
            </div>
            {mode === "3d" ? (
                          <Rack3D
              racks={r}
              selItem={selItem ? { rack: selRack, item: selItem } : null}
              selCable={selCable}
              pending={pending}
              onPickItem={(rack, it) => (onSelectItem(rack, it), setSelCable(""), setPending(null))}
              onPickPort={onPickPort}
              onPickCable={(id) => (setSelCable(id), setPending(null))}
              onPickNothing={() => (setPending(null), setSelCable(""))}
            />
            ) : (
              <div className="overflow-x-auto">
                <RackPatch2D
                  racks={r}
                  face={face2d}
                  selItem={selItem ? { rack: selRack, item: selItem } : null}
                  selCable={selCable}
                  pending={pending}
                  onPickItem={(rack, it) => (onSelectItem(rack, it), setSelCable(""), setPending(null))}
                  onPickPort={onPickPort}
                  onJoin={(a, b) => (onSelectItem(a.rack, a.item), join(a, b))}
                  onPickCable={(id) => (setSelCable(id), setPending(null))}
                  onPickNothing={() => (setPending(null), setSelCable(""))}
                />
                <p className="mt-1.5 text-xs text-zinc-500">Drag from one connector to another to run a cable, or click one and then the other. From the back, the racks and connectors run the other way round, as they would if you walked behind them.</p>
              </div>
            )}
          </>
        )}
      </section>

      <div className="space-y-3">
        <div className="panel !p-3">
          <h2 className="panel-title">{item ? `Connectors on ${item.name || "Unnamed"}` : "Connectors"}</h2>
          {!item ? (
            <p className="text-xs text-zinc-500">Click a unit in the 3D view to give it connectors.</p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
                <label>
                  Type
                  <select className="input mt-0.5 w-full" value={spec.type} onChange={(e) => setSpec({ ...spec, type: e.target.value as PortType })}>
                    {portTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Direction
                  <select className="input mt-0.5 w-full" value={spec.dir} onChange={(e) => setSpec({ ...spec, dir: e.target.value as PortDir })}>
                    <option value="io">In/out</option>
                    <option value="in">In</option>
                    <option value="out">Out</option>
                  </select>
                </label>
                <label>
                  On the
                  <select className="input mt-0.5 w-full" value={spec.face} onChange={(e) => setSpec({ ...spec, face: e.target.value as "front" | "rear" })}>
                    <option value="rear">Back</option>
                    <option value="front">Front</option>
                  </select>
                </label>
                <label>
                  How many
                  <input className="input mt-0.5 w-full" type="number" min={1} max={64} value={spec.count} onChange={(e) => setSpec({ ...spec, count: Math.max(1, Math.min(64, Number(e.target.value) || 1)) })} />
                </label>
                <label className="col-span-2">
                  Name them (for example In or Out)
                  <input className="input mt-0.5 w-full" value={spec.prefix} onChange={(e) => setSpec({ ...spec, prefix: e.target.value })} placeholder="In" />
                </label>
              </div>
              <button type="button" className="btn-primary w-full !py-1.5 text-sm" onClick={() => commit(addPorts(r, selRack, item.id, spec))}>
                Add {spec.count} connector{spec.count === 1 ? "" : "s"}
              </button>
              {item.ports.some((p) => p.through) && (
                <div>
                  <h3 className="mb-1 text-xs font-medium text-zinc-300">Patch panel labels</h3>
                  <p className="mb-1 text-xs text-zinc-500">Each label shows on the front and the back of the jack, and in the signal flow export.</p>
                  <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
                    {item.ports.filter((p) => p.through && p.face === "front").map((p) => (
                      <li key={p.id} className="flex items-center gap-1 text-xs">
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: portTypes.find((t) => t.id === p.type)?.colour }} />
                        <span className="w-6 shrink-0 text-right tabular-nums text-zinc-400">{p.name}</span>
                        <input className="input !py-0.5 text-xs" aria-label={`Label for jack ${p.name}`} placeholder="Label" maxLength={30} value={p.label ?? ""} onChange={(e) => edit(patchPort(r, selRack, item.id, p.id, { label: e.target.value }), `pl${p.id}`)} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {item.ports.length > 0 && !item.ports.some((p) => p.through) && (
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                  {item.ports.map((p) => (
                    <li key={p.id} className="flex items-center gap-1 text-xs">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: portTypes.find((t) => t.id === p.type)?.colour }} />
                      <input className="input !w-24 !py-0.5 text-xs" aria-label="Connector name" value={p.name} onChange={(e) => edit(patchPort(r, selRack, item.id, p.id, { name: e.target.value }), `pn${p.id}`)} />
                      <select className="input !w-auto !py-0.5 text-xs" aria-label={`${p.name} type`} value={p.type} onChange={(e) => commit(patchPort(r, selRack, item.id, p.id, { type: e.target.value as PortType }))}>
                        {portTypes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label.split(" ")[0]}
                          </option>
                        ))}
                      </select>
                      <select className="input !w-auto !py-0.5 text-xs" aria-label={`${p.name} direction`} value={p.dir} onChange={(e) => commit(patchPort(r, selRack, item.id, p.id, { dir: e.target.value as PortDir }))}>
                        <option value="io">I/O</option>
                        <option value="in">In</option>
                        <option value="out">Out</option>
                      </select>
                      <select className="input !w-auto !py-0.5 text-xs" aria-label={`${p.name} side`} value={p.face} onChange={(e) => commit(patchPort(r, selRack, item.id, p.id, { face: e.target.value as "front" | "rear" }))}>
                        <option value="rear">Back</option>
                        <option value="front">Front</option>
                      </select>
                      <button type="button" className="px-1 text-zinc-500 hover:text-zinc-100" aria-label={`Remove ${p.name}`} onClick={() => commit(removePorts(r, selRack, item.id, [p.id]))}>
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {item.ports.length > 1 && (
                <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => commit(removePorts(r, selRack, item.id, item.ports.map((p) => p.id)))}>
                  Remove all connectors
                </button>
              )}
            </div>
          )}
        </div>

        <div className="panel !p-3">
          <h2 className="panel-title">Run a cable from a list</h2>
          {free.length < 2 ? (
            <p className="text-xs text-zinc-500">Give two items connectors first. You can also click connectors in the 3D view.</p>
          ) : (
            <div className="space-y-2 text-xs text-zinc-400">
              <label className="block">
                From
                <select className="input mt-0.5 w-full" value={from} onChange={(e) => (setFrom(e.target.value), setTo(""))}>
                  <option value="">Choose a connector</option>
                  {selectOptions(free)}
                </select>
              </label>
              <label className="block">
                To
                <select className="input mt-0.5 w-full" value={to} disabled={!from} onChange={(e) => setTo(e.target.value)}>
                  <option value="">{from ? "Choose a connector" : "Pick the first end first"}</option>
                  {selectOptions(toChoices, from)}
                </select>
              </label>
              <button
                type="button"
                className="btn w-full !py-1.5 text-sm"
                disabled={!from || !to}
                onClick={() => {
                  const a = free.find((x) => x.key === from);
                  const b = free.find((x) => x.key === to);
                  if (a && b) join(a.ref, b.ref);
                  setFrom("");
                  setTo("");
                }}
              >
                Connect
              </button>
            </div>
          )}
        </div>

        <div className="panel !p-3">
          <div className="mb-1 flex items-center gap-2">
            <h2 className="panel-title !mb-0">Cables ({r.cables.length})</h2>
            {r.cables.length > 1 && (
              <button type="button" className="ml-auto text-xs text-zinc-400 hover:text-zinc-100" onClick={() => commit(renumberCables(r))}>
                Renumber
              </button>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="text-xs text-zinc-500">No cables yet.</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto pr-1 text-xs">
              {rows.map((c) => {
                const cab = r.cables.find((x) => x.id === c.id)!;
                const on = c.id === selCable;
                return (
                  <li key={c.id} className={`rounded-md border p-1.5 ${on ? "border-yellow-400/70 bg-zinc-800" : "border-zinc-800"}`}>
                    <div className="flex items-center gap-1">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: portTypes.find((t) => t.id === cableType(r, cab))?.colour }} />
                      <input className="input !w-16 !py-0.5 text-xs" aria-label="Cable label" value={c.label} onFocus={() => setSelCable(c.id)} onChange={(e) => edit(patchCable(r, c.id, e.target.value), `cl${c.id}`)} />
                      <span className="text-zinc-400">{c.type.split(" ")[0]}</span>
                      <span className="ml-auto text-zinc-200" title={`The run is about ${c.run} m`}>
                        {c.length} m
                      </span>
                      <button type="button" className="px-1 text-zinc-500 hover:text-zinc-100" aria-label={`Remove ${c.label}`} onClick={() => (commit(disconnect(r, c.id)), setSelCable(""))}>
                        ✕
                      </button>
                    </div>
                    <button type="button" className="mt-0.5 block w-full text-left text-zinc-400 hover:text-zinc-100" onClick={() => setSelCable(c.id)}>
                      {c.from} → {c.to}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs text-zinc-500">Cable lengths follow the curve in the 3D view plus slack at each end, up to the next standard length. Racks are taken as standing side by side about half a metre apart.</p>
        </div>

        {checks.length > 0 && (
          <div className="panel !p-3">
            <h2 className="panel-title">Cable checks ({checks.length})</h2>
            <ul className="space-y-1.5 text-xs">
              {checks.map((c, i) => (
                <li key={i} className="flex gap-2">
                  <span className={c.level === "error" ? "text-red-400" : "text-amber-400"} aria-hidden="true">
                    ●
                  </span>
                  <span className="text-zinc-300">{c.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
