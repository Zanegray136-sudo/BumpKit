import type { PortDir, PortType, RackDef, RackKind, Port } from "../utils/rack";

/** A run of connectors on one face. Names count from 1 after the prefix. */
const run = (type: PortType, dir: PortDir, face: "front" | "rear", count: number, prefix = ""): Port[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${face[0]}-${prefix || type}-${i + 1}`.toLowerCase().replace(/\s+/g, ""), name: `${prefix ? `${prefix} ` : ""}${i + 1}`, type, dir, face }));

const A230 = (amps: number) => Math.round(amps * 230);
const AMPS = "The maker lists the current, so watts here is that current at 230 V.";
const SIDES = "Connector counts are from the maker. Check which side each sits on.";

type Gear = Omit<RackDef, "source" | "note" | "ports"> & { note?: string; ports?: Port[]; source: string };
const g = (d: Gear): RackDef => ({ ...d, note: d.note ?? "", ports: d.ports ?? [] });
const kind = (k: RackKind) => k;

// ---- Barco E2 Gen 2 cards

/** The Gen 2 cards the maker lists for the E2: 8 input slots and 4 output slots. */
export type E2Card = "none" | "combo" | "hdmi" | "dp";
export const e2Cards: { id: E2Card; label: string; sdi: number; hdmi: number; dp: number }[] = [
  { id: "none", label: "Empty slot", sdi: 0, hdmi: 0, dp: 0 },
  { id: "combo", label: "4K60 Tri-Combo (4× 12G-SDI, 1 HDMI 2.0, 1 DP 1.2)", sdi: 4, hdmi: 1, dp: 1 },
  { id: "hdmi", label: "HDMI 2.0 quad (4× HDMI)", sdi: 0, hdmi: 4, dp: 0 },
  { id: "dp", label: "DisplayPort 1.2 quad (4× DP)", sdi: 0, hdmi: 0, dp: 4 },
];
export const E2_IN_SLOTS = 8;
export const E2_OUT_SLOTS = 4;
/** A layout that adds up to the maker's totals: 40 inputs (16 SDI, 12 HDMI, 12 DP) and 18 outputs (4 SDI, 13 HDMI, 1 DP). */
export const e2Standard = { inputs: ["combo", "combo", "combo", "combo", "hdmi", "hdmi", "dp", "dp"] as E2Card[], outputs: ["combo", "hdmi", "hdmi", "hdmi"] as E2Card[] };

const E2_SOURCE = "https://assets.barco.com/asset/2a4d3f41-17b4-4d64-8bf7-eaa41962a366/E2-Gen-2-en-Spec-sheet.pdf";

/** An E2 Gen 2 with the chosen cards fitted, one connector per jack on the back. */
export function e2Config(inputs: E2Card[], outputs: E2Card[]): RackDef {
  const ports: Port[] = [];
  const fit = (cards: E2Card[], slots: number, dir: PortDir, label: string) => {
    for (let i = 0; i < slots; i++) {
      const c = e2Cards.find((x) => x.id === (cards[i] ?? "none")) ?? e2Cards[0];
      const add = (type: PortType, n: number, tag: string) => {
        for (let k = 1; k <= n; k++) ports.push({ id: `${dir[0]}${i + 1}-${type}-${k}`, name: `${label}${i + 1} ${tag}${n > 1 ? ` ${k}` : ""}`, type, dir, face: "rear" });
      };
      add("sdi", c.sdi, "SDI");
      add("hdmi", c.hdmi, "HDMI");
      add("displayport", c.dp, "DP");
    }
  };
  fit(inputs, E2_IN_SLOTS, "in", "In");
  fit(outputs, E2_OUT_SLOTS, "out", "Out");
  const count = (cards: E2Card[], slots: number) => cards.slice(0, slots).filter((c) => c !== "none").length;
  return {
    brand: "Barco",
    name: "E2 Gen 2",
    ru: 4,
    watts: 1100,
    kg: 31,
    kind: "video",
    note: `Event Master processor, 1,100 W with dual redundant supplies. ${count(inputs, E2_IN_SLOTS)} of ${E2_IN_SLOTS} input cards and ${count(outputs, E2_OUT_SLOTS)} of ${E2_OUT_SLOTS} output cards fitted.`,
    ports,
    source: E2_SOURCE,
  };
}

/**
 * Real gear, with height, power and weight taken from the maker's own sheet or manual. Where a sheet gives amps, watts is that current at 230 V,
 * and the note says so. Anything a sheet does not state is left out rather than guessed.
 */
export const rackGear: RackDef[] = [
  // ---- Barco (cards can be chosen in the library)
  e2Config(e2Standard.inputs, e2Standard.outputs),
  // ---- Shure
  g({ brand: "Shure", name: "ULXD4D", ru: 1, watts: A230(0.26), kg: 3.36, kind: kind("audio"), note: `Two-channel digital wireless receiver. ${AMPS} Weight is without antennas.`, source: "https://www.manualslib.com/manual/530869/Shure-Ulx-D.html?page=54", ports: [...run("xlr", "out", "rear", 2, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),
  g({ brand: "Shure", name: "ULXD4Q", ru: 1, watts: A230(0.32), kg: 3.45, kind: kind("audio"), note: `Four-channel digital wireless receiver. ${AMPS} Weight is without antennas.`, source: "https://www.manualslib.com/manual/530869/Shure-Ulx-D.html?page=54", ports: [...run("xlr", "out", "rear", 4, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),
  g({ brand: "Shure", name: "AD4D Axient Digital", ru: 1, watts: A230(0.68), kg: 4.6, kind: kind("audio"), note: `Two-channel receiver. ${AMPS} Weight is without antennas.`, source: "https://goknight.com/content/documentation/Axient-Digital_Specification-Sheet_AD600_Letter_EN%20(1)%20(2).pdf", ports: [...run("xlr", "out", "rear", 2, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),
  g({ brand: "Shure", name: "AD4Q Axient Digital", ru: 1, watts: A230(0.68), kg: 4.8, kind: kind("audio"), note: `Four-channel receiver. ${AMPS} Weight is without antennas.`, source: "https://goknight.com/content/documentation/Axient-Digital_Specification-Sheet_AD600_Letter_EN%20(1)%20(2).pdf", ports: [...run("xlr", "out", "rear", 4, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),
  g({ brand: "Shure", name: "PSM1000 P10T", ru: 1, watts: A230(0.5), kg: 4.7, kind: kind("audio"), note: `Dual-channel in-ear transmitter. ${AMPS}`, source: "https://manualmachine.com/shure/psm1000/6487779-specification-sheet", ports: run("ethernet", "io", "rear", 2, "Network") }),

  // ---- Sennheiser
  g({ brand: "Sennheiser", name: "EW-DX EM 4 Dante", ru: 1, watts: 37, kg: 4.56, kind: kind("audio"), note: "Four-channel digital receiver. Maximum power consumption. Weight is without antennas and power supply.", source: "https://docs.cloud.sennheiser.com/en-us/ew-d/ew-d/specifications-ew-dx-em4-dante.html" }),

  // ---- Yamaha
  g({ brand: "Yamaha", name: "Rio3224-D2", ru: 5, watts: 120, kg: 13.5, kind: kind("audio"), note: `Dante stage box. 220 mm high.`, source: "https://usa.yamaha.com/products/proaudio/interfaces/r_series_adda_2/specs.html" }),
  g({ brand: "Yamaha", name: "Rio1608-D2", ru: 3, watts: 72, kg: 9.6, kind: kind("audio"), note: `Dante stage box. 132 mm high.`, source: "https://usa.yamaha.com/products/proaudio/interfaces/r_series_adda_2/specs.html" }),
  g({ brand: "Yamaha", name: "Rio3224-D3", ru: 5, watts: 100, kg: 13.2, kind: kind("audio"), note: `32 in, 16 out, Dante. 220 mm high. ${SIDES}`, source: "https://usa.yamaha.com/business/audio/products/interfaces/r-series-adda-3/index.html", ports: [...run("xlr", "in", "front", 32, "In"), ...run("xlr", "out", "front", 16, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),
  g({ brand: "Yamaha", name: "Rio1608-D3", ru: 3, watts: 60, kg: 9.4, kind: kind("audio"), note: `16 in, 8 out, Dante. 132 mm high. ${SIDES}`, source: "https://usa.yamaha.com/business/audio/products/interfaces/r-series-adda-3/index.html", ports: [...run("xlr", "in", "front", 16, "In"), ...run("xlr", "out", "front", 8, "Out"), ...run("ethernet", "io", "rear", 2, "Dante")] }),

  // ---- Powersoft
  g({ brand: "Powersoft", name: "X4", ru: 1, watts: 3000, kg: 15, kind: kind("audio"), note: "Four-channel amplifier with DSP. Watts is the maximum the maker lists, with idle under 100 W.", source: "https://heliart.ee/static/custom/File/Tooteinfo/powersoft/powersoft_X4_data_en_WEB.pdf", ports: [...run("xlr", "in", "rear", 4, "Analog in"), ...run("xlr", "in", "rear", 2, "AES3 in")] }),
  g({ brand: "Powersoft", name: "X4L", ru: 2, watts: 5000, kg: 24, kind: kind("audio"), note: "Four-channel amplifier with DSP. Watts is the maximum the maker lists.", source: "https://www.la-bs.com/Objets/X4L-DSP-D_dt.pdf" }),

  // ---- Luminex
  g({ brand: "Luminex", name: "GigaCore 16t", ru: 1, watts: 30, kg: 4, kind: kind("network"), note: "Without PoE. 510 W with the PoE model. The 16 copper ports are 8 etherCON, 4 on the front and 4 on the back, and 8 RJ45 on the back.", source: "https://www.luminex.be/?p=18127", ports: [...run("ethernet", "io", "front", 4, "Front"), ...run("ethernet", "io", "rear", 12, "Rear")] }),

  // ---- Blackmagic Design
  g({ brand: "Blackmagic Design", name: "Videohub 10x10 12G", ru: 1, watts: 21, kg: 0, kind: kind("video"), note: "Maximum power 20.8 W. The maker's page does not list a weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs", ports: [...run("sdi", "in", "rear", 10, "In"), ...run("sdi", "out", "rear", 10, "Out")] }),
  g({ brand: "Blackmagic Design", name: "Videohub 20x20 12G", ru: 1, watts: 28, kg: 0, kind: kind("video"), note: "Maximum power 27.5 W. The maker's page does not list a weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs", ports: [...run("sdi", "in", "rear", 20, "In"), ...run("sdi", "out", "rear", 20, "Out")] }),
  g({ brand: "Blackmagic Design", name: "Videohub 40x40 12G", ru: 2, watts: 47, kg: 0, kind: kind("video"), note: "Maximum power 46.5 W. The maker's page does not list a weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs", ports: [...run("sdi", "in", "rear", 40, "In"), ...run("sdi", "out", "rear", 40, "Out")] }),
  g({ brand: "Blackmagic Design", name: "Videohub 80x80 12G", ru: 4, watts: 92, kg: 0, kind: kind("video"), note: "Maximum power 92 W. The maker's page does not list a weight. 80 in and 80 out on the back.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs" }),
  g({ brand: "Blackmagic Design", name: "Videohub 120x120 12G", ru: 6, watts: 140, kg: 0, kind: kind("video"), note: "Maximum power 140 W. The maker's page does not list a weight. 120 in and 120 out on the back.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs" }),

  // ---- Barco

  // ---- disguise
  g({ brand: "disguise", name: "vx 4+", ru: 4, watts: 785, kg: 21, kind: kind("video"), note: "Media server. Peak power 785 W.", source: "https://www.disguise.one/media/8645/spec_sheet_vx-4plus.pdf" }),
  g({ brand: "disguise", name: "vx 4", ru: 4, watts: 858, kg: 21, kind: kind("video"), note: "Media server. Peak power 858 W.", source: "https://help.disguise.one/hardware/legacy/vx4/vx4-specs" }),

  // ---- MA Lighting
  ...["M", "L", "XL"].map((m) =>
    g({ brand: "MA Lighting", name: `grandMA3 processing unit ${m}`, ru: 2, watts: 200, kg: 5, kind: kind("lighting"), note: `Maximum 200 VA. 8 DMX out, 2 etherCON, powerCON TRUE1 and 3 USB. ${SIDES}`, source: "https://help.malighting.com/grandMA3/2.0/HTML/key_pu_technical_data.html", ports: [...run("dmx", "out", "rear", 8, "DMX"), ...run("ethernet", "io", "rear", 2, "Net"), ...run("powercon", "in", "rear", 1, "Power"), ...run("usb", "io", "rear", 3, "USB")] })
  ),
  g({ brand: "MA Lighting", name: "grandMA3 onPC rack-unit", ru: 2, watts: 100, kg: 4, kind: kind("lighting"), note: "Maximum 100 VA. 87 mm high. Connectors are those on the rear panel.", source: "https://help.malighting.com/grandMA3/2.3/HTML/key_rack_unit_technical_data.html", ports: [...run("displayport", "out", "rear", 2, "Screen"), ...run("ethernet", "io", "rear", 2, "Net"), ...run("dmx", "out", "rear", 2, "DMX out"), ...run("dmx", "in", "rear", 1, "DMX in"), ...run("usb", "io", "rear", 4, "USB"), ...run("iec", "in", "rear", 1, "Power")] }),
  // ---- Midas
  g({ brand: "Midas", name: "DL251", ru: 5, watts: 110, kg: 10, kind: kind("audio"), note: `48 mic/line in, 16 line out, with dual redundant supplies. Watts is the maker's figure for both supplies at 230 V. ${SIDES}`, source: "https://shop.solotech.com/products/midas-dl251-48-in-16-output-digital-stage-box", ports: [...run("xlr", "in", "rear", 48, "In"), ...run("xlr", "out", "rear", 16, "Out")] }),
  g({ brand: "Midas", name: "DL32", ru: 3, watts: 55, kg: 5.7, kind: kind("audio"), note: "32 mic/line in, 16 line out, all on the front panel.", source: "https://www.musiciansfriend.com/pro-audio/midas-dl32-32-input-digital-stage-box/j38604000000000?index=14", ports: [...run("xlr", "in", "front", 32, "In"), ...run("xlr", "out", "front", 16, "Out")] }),
  // ---- Allen & Heath
  g({ brand: "Allen & Heath", name: "GX4816", ru: 5, watts: 80, kg: 8, kind: kind("audio"), note: `48 mic in, 16 XLR out. Maximum mains consumption. ${SIDES}`, source: "https://media.musson.com/mti/docs/g/x/gx4816-datasheet.pdf", ports: [...run("xlr", "in", "front", 48, "In"), ...run("xlr", "out", "front", 16, "Out")] }),
  g({ brand: "Allen & Heath", name: "DX168-R", ru: 2, watts: 35, kg: 0, kind: kind("audio"), note: `16 mic/line in, 8 XLR out. Maximum power. The listing does not give a weight. ${SIDES}`, source: "https://www.markertek.com/product/ah-dx168-r/allen-heath-dx168-r-2ru-16x8-rack-mount-dx-96khz-xlr-scalable-i-o-expander-for-allen-heath-digital-mixers", ports: [...run("xlr", "in", "front", 16, "In"), ...run("xlr", "out", "front", 8, "Out")] }),
  // ---- DiGiCo
  g({ brand: "DiGiCo", name: "SD-MiNi Rack", ru: 4, watts: 0, kg: 0, kind: kind("audio"), note: "Dual redundant supplies. The listing gives the height only. Power and weight depend on the cards fitted, so enter yours.", source: "https://shop.solotech.com/products/digico-sd-mini-rack-stage-box" }),
  g({ brand: "DiGiCo", name: "D2-Rack", ru: 9, watts: 0, kg: 0, kind: kind("audio"), note: "Redundant supplies. The listing gives the height only, so enter power and weight for your cards.", source: "https://shop.solotech.com/products/digico-d2-rack" }),
  // ---- Lab.gruppen
  g({ brand: "Lab.gruppen", name: "PLM 12K44", ru: 2, watts: 0, kg: 16.5, kind: kind("audio"), note: "Four-channel amplifier with DSP, 4 x 3000 W into 4 ohms. The listing gives no power draw, so enter yours.", source: "https://www.thomannmusic.com/lab_gruppen_plm_12k44_sp.htm" }),
  // ---- Shure
  g({ brand: "Shure", name: "UA844+SWB", ru: 1, watts: 0, kg: 0, kind: kind("audio"), note: "Five-way antenna and power distribution, fed by an external DC supply (14 to 18 V). The listing gives no weight or draw.", source: "https://www.andertons.co.uk/shure-antenna-power-distribution-system-470-690-mhz/" }),

  // ---- Luminex
  g({ brand: "Luminex", name: "GigaCore 26i", ru: 1, watts: 30, kg: 4, kind: kind("network"), note: "26 gigabit ports. Maximum 30 W, or 430 W with PoE. Discontinued by Luminex.", source: "https://aclighting.com/gigacore-26i" }),
  // ---- Netgear
  g({ brand: "Netgear", name: "M4250 MSM4214X", ru: 1, watts: 0, kg: 1.745, kind: kind("network"), note: "12 x 2.5G and 2 x SFP+, with the ports facing the back. The page gives no power figure.", source: "https://www.netgear.com/uk/business/wired/switches/fully-managed/msm4214x/", ports: [...run("ethernet", "io", "rear", 12, "2.5G"), ...run("fibre", "io", "rear", 2, "SFP+")] }),
  g({ brand: "Netgear", name: "M4250 GSM4230PX", ru: 1, watts: 47, kg: 0, kind: kind("network"), note: "24 x 1G PoE+ (480 W budget), 2 x 1G and 4 x SFP+. 47 W without PoE, 614 W with it. The page gives no weight.", source: "https://www.netgear.com/no/business/wired/switches/fully-managed/gsm4230px/" }),

  // ---- Pathway
  g({ brand: "Pathway", name: "Pathport OCTO 6421", ru: 1, watts: 0, kg: 2.2, kind: kind("lighting"), note: "Eight-port DMX/RDM gateway with XLR5 on the rear. 40 mm high. The sheets give no power draw.", source: "https://el3.co.jp/en/products/405", ports: run("dmx", "out", "rear", 8, "DMX") }),

  // ---- Novastar
  g({ brand: "Novastar", name: "MCTRL4K", ru: 2, watts: 30, kg: 4.6, kind: kind("video"), note: "LED controller with a DisplayPort 1.2 input, 16 Ethernet outputs and four 10G optical outputs (89 mm high).", source: "https://www.rentex.com/wp-content/uploads/2018/02/NovaStar-Controller-MCTRL4K-Specifications-Rev1.0.1.pdf", ports: [...run("displayport", "in", "rear", 1, "DP in"), ...run("ethernet", "out", "rear", 16, "Out"), ...run("fibre", "out", "rear", 4, "10G out")] }),
  g({ brand: "Novastar", name: "VX4S", ru: 1, watts: 25, kg: 2.55, kind: kind("video"), note: "All-in-one LED controller, 45 mm high. The maker's sheet gives 25 W, though Elation lists 16 W.", source: "https://benelux.novelty.fr/download/materiel_fiches_techniques/novastar_vx4s_ft.pdf" }),
  // ---- Brompton
  g({ brand: "Brompton", name: "Tessera SX40", ru: 2, watts: 144, kg: 7.5, kind: kind("video"), note: "LED processor. 1 SDI and 1 HDMI 2.0 in, 40 RJ45 out, 4 x 10G single-mode out, 2 x 1G control, DMX.", source: "https://www.roevisual.com/us-en/products/sx-40-led-processing-platform", ports: [...run("sdi", "in", "rear", 1, "SDI in"), ...run("hdmi", "in", "rear", 1, "HDMI in"), ...run("ethernet", "out", "rear", 40, "RJ45 out"), ...run("fibre", "out", "rear", 4, "10G out"), ...run("ethernet", "io", "rear", 2, "Control")] }),
  // ---- Analog Way
  g({ brand: "Analog Way", name: "Aquilon RS2", ru: 4, watts: 700, kg: 0, kind: kind("video"), note: "Maximum consumption with redundant supplies. Inputs and outputs depend on the cards fitted. The sheets give no weight.", source: "https://ret.de/media/uploads/2020/02/AnalogWay_Aquilon_RS2_Datenblatt.pdf" }),
  // ---- Blackmagic Design
  g({ brand: "Blackmagic Design", name: "ATEM 4 M/E Constellation 4K Plus", ru: 4, watts: 400, kg: 0, kind: kind("video"), note: "80 SDI inputs and 52 SDI outputs, with two internal supplies. Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/ae/products/atemconstellation/techspecs/W-APS-26" }),

  // ---- Furman
  g({ brand: "Furman", name: "PL-PLUS C", ru: 1, watts: 0, kg: 5.4, kind: kind("power"), note: "15 A power conditioner with nine outlets. It passes power through, so leave watts at 0. Weight is 12 lb.", source: "https://www.guitarcenter.com/Furman/PL-Plus-C-Power-Conditioner.gc" }),
  // ---- APC
  g({ brand: "APC", name: "Smart-UPS C SMC1500-2UC", ru: 2, watts: 0, kg: 25.3, kind: kind("power"), note: "1500 VA UPS. It supplies power rather than drawing it, so check its rating against your rack total.", source: "https://www.markertek.com/Attachments/Specifications/APC/SMC1500-2UC-Specifications.pdf" }),
];

