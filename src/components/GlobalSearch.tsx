import { useEffect, useMemo, useRef, useState } from "react";
import { modules } from "./Hub";
import { gearKey, OPEN_SEARCH_EVENT, queueGear } from "../utils/rackHandoff";
import type { RackDef } from "../utils/rack";

type Hit = { id: string; group: string; label: string; sub?: string; run: () => void };

/** Ctrl/Cmd + K on every Bumpkit page: jump to a module or add rack gear by name. */
export default function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [gear, setGear] = useState<RackDef[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const toggle = () => {
      setOpen((o) => !o);
      setQ("");
      setIndex(0);
    };
    // The LED planner has its own Ctrl+K palette, so this one stays out of its way.
    const mine = () => /^#?\/?(hub|rack|lighting|signal|gear|schedule|audio|pyro)?$/.test(window.location.hash);
    const onKey = (e: KeyboardEvent) => {
      if (!mine()) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => {
      setOpen(true);
      setQ("");
      setIndex(0);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  // The product list is big, so it is only fetched the first time search opens.
  useEffect(() => {
    if (!open || gear.length) return;
    let live = true;
    void Promise.all([import("../data/rackGear"), import("../utils/rack")]).then(([a, b]) => {
      if (live) setGear([...a.rackGear, ...b.rackLibrary]);
    });
    return () => {
      live = false;
    };
  }, [open, gear.length]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const hits = useMemo<Hit[]>(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const go = (href: string) => () => {
      window.location.hash = href.replace(/^#/, "");
    };
    const mods: Hit[] = [
      { id: "m-hub", group: "Go to", label: "Home", sub: "All modules", run: go("#/hub") },
      ...modules.filter((m) => m.href).map((m) => ({ id: `m-${m.id}`, group: "Go to", label: m.name, sub: m.blurb, run: go(m.href!) })),
    ].filter((h) => words.every((w) => `${h.label} ${h.sub ?? ""}`.toLowerCase().includes(w)));
    if (words.length === 0) return mods;
    const products: Hit[] = [];
    for (const d of gear) {
      if (products.length >= 40) break;
      if (!words.every((w) => `${d.brand} ${d.name}`.toLowerCase().includes(w))) continue;
      products.push({
        id: `g-${gearKey(d)}`,
        group: "Add to rack",
        label: gearKey(d),
        sub: `${d.half ? "½ " : ""}${d.ru}U${d.watts ? ` · ${d.watts} W` : ""}${d.kg ? ` · ${d.kg} kg` : ""}`,
        run: () => {
          queueGear([gearKey(d)]);
          window.location.hash = "/rack";
        },
      });
    }
    return [...mods, ...products];
  }, [q, gear]);

  if (!open) return null;

  const choose = (h: Hit | undefined) => {
    if (!h) return;
    setOpen(false);
    h.run();
  };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-start justify-center bg-black/60 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div role="dialog" aria-label="Search Bumpkit" className="w-[560px] max-w-[92vw] overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((i) => Math.min(hits.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") choose(hits[index]);
          }}
          placeholder="Search modules and rack gear, such as Novastar or Videohub…"
          aria-label="Search Bumpkit"
          className="w-full border-b border-zinc-800 bg-transparent px-4 py-3 text-sm text-zinc-50 outline-none placeholder:text-zinc-500"
        />
        <ul className="max-h-[55vh] overflow-auto py-1">
          {hits.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">{gear.length ? "Nothing matches." : "Loading the product list…"}</li>}
          {hits.map((h, i) => (
            <li key={h.id}>
              <button type="button" onMouseEnter={() => setIndex(i)} onClick={() => choose(h)} className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm ${i === index ? "bg-zinc-800 text-zinc-50" : "text-zinc-300"}`}>
                <span className="min-w-0 truncate">
                  <span className="mr-2 text-[11px] uppercase tracking-wider text-zinc-500">{h.group}</span>
                  {h.label}
                </span>
                {h.sub && <span className="max-w-[45%] shrink-0 truncate text-xs text-zinc-500">{h.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
        <p className="border-t border-zinc-800 px-4 py-1.5 text-[11px] text-zinc-500">↑↓ to move · Enter to open or add · Esc to close</p>
      </div>
    </div>
  );
}
