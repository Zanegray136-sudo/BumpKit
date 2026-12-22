import { emptyDiagram, loadDiagram, parseDiagram, saveDiagram, type Diagram } from "./signal";
import { loadGear, parseGear, saveGear } from "./gearLibrary";
import { loadSets, loadVersions, parseSets, parseVersions, saveSets, saveVersions, type GearSet, type Version } from "./signalSaved";
import { isRacksEmpty, loadRacks, parseRacks, saveRacks, emptyRacks, type Racks } from "./rack";
import { emptyLighting, fromOldRows, loadLighting, parseLighting, saveLighting, type Lighting } from "./lighting";
import { TABLE_IDS, cleanRows, loadRows, saveRows, type Row } from "./tables";

/** Everything in a show beyond the LED screens: the signal diagram, the lists and the saved gear. */
export type ShowData = {
  signal: Diagram;
  gear: ReturnType<typeof loadGear>;
  tables: Record<string, Row[]>;
  lighting?: Lighting;
  racks?: Racks;
  /** Saved versions of the diagram and saved gear sets. Left out of share links to keep them short. */
  versions?: Version[];
  sets?: GearSet[];
};

export const emptyShow = (): ShowData => ({ signal: emptyDiagram(), gear: [], tables: {}, versions: [], sets: [] });

const isEmpty = (s: ShowData) => s.signal.nodes.length === 0 && s.signal.zones.length === 0 && s.signal.notes.length === 0 && s.gear.length === 0 && Object.values(s.tables).every((r) => r.length === 0) && (s.lighting?.fixtures.length ?? 0) === 0 && !s.racks;

/** What this browser holds now. Null when there is nothing, so empty shows don't add to a file. */
export function collectShow(extras = true): ShowData | null {
  const tables: Record<string, Row[]> = {};
  for (const id of TABLE_IDS) {
    const rows = loadRows(id);
    if (rows.length) tables[id] = rows;
  }
  const s: ShowData = { signal: loadDiagram(), gear: loadGear(), tables };
  const lighting = loadLighting();
  if (lighting.fixtures.length) s.lighting = lighting;
  const racks = loadRacks();
  if (!isRacksEmpty(racks)) s.racks = racks;
  if (isEmpty(s)) return null;
  if (extras) {
    const versions = loadVersions();
    const sets = loadSets();
    if (versions.length) s.versions = versions;
    if (sets.length) s.sets = sets;
  }
  return s;
}

/** Reads the show part of a saved file. Anything unreadable is left out. */
export function cleanShow(raw: unknown): ShowData | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as { signal?: unknown; gear?: unknown; tables?: unknown; versions?: unknown; sets?: unknown; lighting?: unknown; racks?: unknown };
  const tables: Record<string, Row[]> = {};
  if (o.tables && typeof o.tables === "object") {
    for (const id of TABLE_IDS) {
      const rows = cleanRows((o.tables as Record<string, unknown>)[id]);
      if (rows.length) tables[id] = rows;
    }
  }
  const s: ShowData = { signal: parseDiagram(o.signal), gear: parseGear(o.gear), tables };
  // Files from before the lighting page kept it as a table.
  const lighting = o.lighting ? parseLighting(o.lighting) : fromOldRows(o.tables && typeof o.tables === "object" ? cleanRows((o.tables as Record<string, unknown>).lighting) : []);
  if (lighting.fixtures.length) s.lighting = lighting;
  if (o.racks) {
    const racks = parseRacks(o.racks);
    if (!isRacksEmpty(racks)) s.racks = racks;
  }
  if (isEmpty(s)) return undefined;
  const versions = parseVersions(o.versions);
  const sets = parseSets(o.sets);
  if (versions.length) s.versions = versions;
  if (sets.length) s.sets = sets;
  return s;
}

/** Puts a show's data in this browser, replacing what was there. */
export function applyShow(show: ShowData) {
  saveDiagram(show.signal);
  saveGear(show.gear);
  for (const id of TABLE_IDS) saveRows(id, show.tables[id] ?? []);
  saveLighting(show.lighting ?? emptyLighting());
  saveRacks(show.racks ?? emptyRacks());
  // Older files and share links don't carry these, so they leave what's here alone.
  if (show.versions) saveVersions(show.versions);
  if (show.sets) saveSets(show.sets);
}
