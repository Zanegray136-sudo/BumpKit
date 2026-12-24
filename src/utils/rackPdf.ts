import { panelRows, signalFlows } from "./rackFlow";
import { cableRows, cableSummary } from "./rackCables";
import { itemsTopDown, rackKinds, rackSummary, rackTotals, type RackKind, type RackOptions, type Racks } from "./rack";

const colour: Record<RackKind, [number, number, number]> = {
  audio: [37, 99, 235],
  video: [124, 58, 237],
  network: [13, 148, 136],
  power: [217, 119, 6],
  lighting: [219, 39, 119],
  panel: [113, 113, 122],
  other: [82, 82, 91],
};

/** A landscape PDF: each rack drawn to scale beside its item list, then power and weight, then a packing summary. */
export async function downloadRackPdf(r: Racks, showName: string, fileBase: string, opts: RackOptions = {}, paper: "a4" | "letter" = "a4") {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: paper, orientation: "landscape" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 12;
  const date = new Date().toLocaleDateString();
  let first = true;

  const page = (title: string) => {
    if (!first) doc.addPage();
    first = false;
    doc.setTextColor(20, 20, 20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(title, m, m + 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(110, 110, 110);
    doc.text(`${showName}  |  ${date}`, W - m, m + 4, { align: "right" });
    return m + 12;
  };

  const table = (title: string, cols: { t: string; w: number; right?: boolean }[], rows: string[][], x0 = m, width = W - m * 2, firstY?: number) => {
    const total = cols.reduce((s, c) => s + c.w, 0);
    const k = width / total;
    const cw = cols.map((c) => c.w * k);
    const rh = 6;
    let y = 0;
    const header = (newPage: boolean) => {
      y = newPage ? page(title) : firstY!;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(20, 20, 20);
      let x = x0;
      cols.forEach((c, i) => {
        doc.text(c.t, c.right ? x + cw[i] - 1 : x + 1, y, { align: c.right ? "right" : "left" });
        x += cw[i];
      });
      doc.setDrawColor(150, 150, 150);
      doc.line(x0, y + 1.8, x0 + width, y + 1.8);
      y += rh;
      doc.setFont("helvetica", "normal");
    };
    header(firstY === undefined);
    for (const row of rows) {
      if (y > H - m) {
        firstY = undefined;
        header(true);
      }
      let x = x0;
      row.forEach((cell, i) => {
        const t = doc.splitTextToSize(cell, cw[i] - 2)[0] ?? "";
        doc.text(t, cols[i].right ? x + cw[i] - 1 : x + 1, y, { align: cols[i].right ? "right" : "left" });
        x += cw[i];
      });
      y += rh;
    }
  };

  for (const k of r.racks) {
    const top = page(`${k.name} (${k.ru}U)`);
    const avail = H - m - top - 4;
    const u = Math.min(9, avail / k.ru);
    const label = 8;
    const inner = 70;
    const x0 = m + label;
    const topY = top + 2;
    doc.setDrawColor(90, 90, 90);
    doc.setLineWidth(0.3);
    doc.rect(x0, topY, inner, k.ru * u);
    doc.setFontSize(Math.max(5, Math.min(8, u * 0.9)));
    for (let s = 1; s <= k.ru; s++) {
      const y = topY + (k.ru - s) * u;
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.1);
      doc.line(x0, y, x0 + inner, y);
      doc.setTextColor(110, 110, 110);
      doc.text(String(s), x0 - 1.5, y + u / 2 + 1, { align: "right" });
    }
    for (const it of k.items) {
      const y = topY + (k.ru - (it.slot + it.ru - 1)) * u;
      const [cr, cg, cb] = colour[it.kind];
      doc.setFillColor(cr, cg, cb);
      doc.rect(x0 + 0.4, y + 0.4, inner - 0.8, it.ru * u - 0.8, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.text(doc.splitTextToSize(it.name || "Unnamed", inner - 3)[0] ?? "", x0 + 1.5, y + Math.min(it.ru * u / 2 + 1, u * 0.65 + 0.5));
      doc.setFont("helvetica", "normal");
    }
    const t = rackTotals(k, opts);
    const tx = x0 + inner + 10;
    const rows = itemsTopDown(k).map((i) => [i.ru > 1 ? `${i.slot}-${i.slot + i.ru - 1}` : String(i.slot), i.name || "Unnamed", i.brand, rackKinds.find((x) => x.id === i.kind)?.label ?? "", i.watts ? String(i.watts) : "", i.kg ? String(i.kg) : "", i.note]);
    if (rows.length) {
      table(
        k.name,
        [{ t: "Unit", w: 12 }, { t: "Item", w: 50 }, { t: "Brand", w: 28 }, { t: "Type", w: 24 }, { t: "Watts", w: 14, right: true }, { t: "Kg", w: 12, right: true }, { t: "Notes", w: 40 }],
        rows,
        tx,
        W - m - tx,
        top
      );
    }
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    const volts = opts.volts ?? 230;
    doc.text(`${t.items} items, ${t.usedRu} of ${k.ru}U used.  ${t.watts} W, ${t.amps} A at ${volts} V, ${t.btu} BTU/h.  Gear ${t.gearKg} kg${k.caseKg ? `, case ${k.caseKg} kg, total ${t.kg} kg` : ""}${k.maxKg ? ` (limit ${k.maxKg} kg)` : ""}.`, tx, H - m - 1);
  }

  if (r.racks.length) {
    const volts = opts.volts ?? 230;
    table(
      `Power and weight (${volts} V, ${opts.breaker ?? 16} A supplies at ${Math.round((opts.load ?? 0.8) * 100)}%)`,
      [{ t: "Rack", w: 50 }, { t: "Used U", w: 16, right: true }, { t: "Watts", w: 18, right: true }, { t: "Amps", w: 16, right: true }, { t: "Heat BTU/h", w: 22, right: true }, { t: "Gear kg", w: 18, right: true }, { t: "Total kg", w: 18, right: true }, { t: "Missing", w: 50 }],
      r.racks.map((k) => {
        const t = rackTotals(k, opts);
        return [k.name, `${t.usedRu}/${k.ru}`, String(t.watts), String(t.amps), String(t.btu), String(t.gearKg), String(t.kg), [t.unknownPower ? `${t.unknownPower} no watts` : "", t.unknownWeight ? `${t.unknownWeight} no weight` : ""].filter(Boolean).join(", ")];
      })
    );
    const sum = rackSummary(r);
    if (sum.length) {
      table(
        "Packing summary",
        [{ t: "Item", w: 70 }, { t: "Brand", w: 36 }, { t: "Height U", w: 16, right: true }, { t: "Qty", w: 12, right: true }, { t: "Watts", w: 18, right: true }, { t: "Kg", w: 18, right: true }],
        sum.map((s) => [s.name, s.brand, String(s.ru), String(s.qty), s.watts ? String(s.watts) : "", s.kg ? String(s.kg) : ""])
      );
    }
  }
  const cables = cableRows(r);
  if (cables.length) {
    table("Patch cables", [{ t: "Label", w: 18 }, { t: "Type", w: 30 }, { t: "From", w: 80 }, { t: "To", w: 80 }, { t: "Run m", w: 14, right: true }, { t: "Cable m", w: 16, right: true }], cables.map((c) => [c.label, c.type, c.from, c.to, String(c.run), String(c.length)]));
    table("Cables to pack", [{ t: "Type", w: 50 }, { t: "Length m", w: 24, right: true }, { t: "Qty", w: 16, right: true }], cableSummary(r).map((c) => [c.type, String(c.length), String(c.qty)]));
  }
  const flows = signalFlows(r);
  if (flows.length) {
    table("Signal flow", [{ t: "#", w: 8 }, { t: "Signal", w: 24 }, { t: "From", w: 80 }, { t: "Via patch panel", w: 60 }, { t: "To", w: 80 }, { t: "Cables", w: 30 }, { t: "Check", w: 40 }], flows.map((f) => [String(f.n), f.type.split(" ")[0], f.from, f.via.join(" > "), f.to, f.cables.join(" > "), f.note]));
  }
  const panels = panelRows(r);
  if (panels.length) {
    table("Patch panel labels", [{ t: "Rack", w: 30 }, { t: "Panel", w: 40 }, { t: "Jack", w: 12 }, { t: "Label", w: 36 }, { t: "Front goes to", w: 80 }, { t: "Back goes to", w: 80 }], panels.map((p) => [p.rack, p.panel, p.jack, p.label, p.front, p.rear]));
  }
  doc.save(`${fileBase}-racks.pdf`);
}
