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
  g({ brand: "APC", name: "Smart-UPS C SMC1500-2UC", ru: 2, watts: 0, kg: 25.3, kind: kind("power"), note: "1500 VA UPS. It supplies power rather than drawing it, so check its rating against your rack total.", source: "https://www.markertek.com/Attachments/Specifications/APC/SMC1500-2UC-Specifications.pdf" }),
  // ================= Batch 2 =================
  // ---- Sennheiser
  g({ brand: "Sennheiser", name: "EM 6000", ru: 1, watts: 35, kg: 5.2, kind: kind("audio"), note: "Two-channel digital receiver. Maximum 35 W on the spec sheet, though some Sennheiser pages show 85 W.", source: "https://www.sennheiser.com/globalassets/digizuite/41648-en-sp_1192_v13.0_em_6000_product_specification_en.pdf" }),
  g({ brand: "Sennheiser", name: "EM 6000 Dante", ru: 1, watts: 35, kg: 5.2, kind: kind("audio"), note: "Two-channel digital receiver with two shielded RJ-45 Dante connections.", source: "https://www.sennheiser.com/globalassets/digizuite/41648-en-sp_1192_v13.0_em_6000_product_specification_en.pdf", ports: run("ethernet", "io", "rear", 2, "Dante") }),
  g({ brand: "Sennheiser", name: "SR 2050 IEM", ru: 1, watts: A230(0.2), kg: 2.9, kind: kind("audio"), note: `Twin in-ear transmitter. ${AMPS}`, source: "https://www.fullcompass.com/common/files/38769-SR2050XPIEMDatasheet.pdf" }),
  // ---- QSC
  g({ brand: "QSC", name: "CXD4.5Q", ru: 2, watts: 0, kg: 10, kind: kind("audio"), note: "Four-channel networked amplifier with DSP, 89 mm high. The spec gives no power draw.", source: "https://de.qsys.com/resource-files/productresources/amp/cxd-q/cxd4.5q/q_amp_cxdq_45_archengspecs.txt" }),
  g({ brand: "QSC", name: "PLD4.5", ru: 2, watts: 0, kg: 10, kind: kind("audio"), note: "Four-channel amplifier with DSP, 22 lb. The listing gives no power draw.", source: "https://www.markertek.com/product/qsc-pld4-5/qsc-pld4-5-processing-amplifier-2000-w-x-4-ch", ports: run("xlr", "in", "rear", 4, "In") }),
  // ---- d&b audiotechnik
  g({ brand: "d&b audiotechnik", name: "D40", ru: 2, watts: 0, kg: 13.8, kind: kind("audio"), note: "Four-channel amplifier. Two RJ45 Ethernet ports and a powerCON TRUE1 mains input.", source: "https://www.dbaudio.com/global/en/products/amplifiers/d40/", ports: [...run("ethernet", "io", "rear", 2, "Net"), ...run("powercon", "in", "rear", 1, "Power")] }),
  g({ brand: "d&b audiotechnik", name: "D80", ru: 2, watts: 0, kg: 0, kind: kind("audio"), note: "Four-channel amplifier, 4 x 4000 W into 4 ohms. The page gives no weight or power draw.", source: "https://www.dbaudio.com/global/en/products/amplifiers/d80/" }),
  g({ brand: "d&b audiotechnik", name: "40D", ru: 2, watts: 2900, kg: 13.3, kind: kind("audio"), note: "Four-channel installation amplifier. Peak output consumption is 2900 W, 130 W at idle.", source: "https://www.dbaudio.com/assets/products/downloads/manuals-documentation/electronics/dbaudio-datasheet-40d-1.4-en.pdf" }),
  // ---- Crown
  g({ brand: "Crown", name: "I-Tech 12000HD", ru: 2, watts: 0, kg: 12.7, kind: kind("audio"), note: "Two-channel amplifier, 4500 W per channel at 4 ohms, 20 A IEC inlet. The sheet gives no power draw.", source: "https://jblpro.com/de/products/i-tech-12000hd.html" }),
  g({ brand: "Crown", name: "I-Tech 4x3500HD", ru: 2, watts: 0, kg: 13.2, kind: kind("audio"), note: "Four-channel amplifier, 2000 W per channel at 4 ohms. The sheet gives no power draw.", source: "https://jblpro.com/en/products/i-tech-4x3500hd.html" }),
  // ---- Yamaha
  g({ brand: "Yamaha", name: "Tio1608-D2", ru: 2, watts: 0, kg: 5.7, kind: kind("audio"), note: "Dante I/O rack with 16 mic/line in and 8 line out. The sheet gives no power draw.", source: "https://leisuretec.co.uk/cdn/shop/files/Tio1608-D2_Datasheet.pdf", ports: [...run("xlr", "in", "rear", 16, "In"), ...run("xlr", "out", "rear", 8, "Out")] }),
  g({ brand: "Yamaha", name: "DSP-RX-EX", ru: 5, watts: 190, kg: 20, kind: kind("audio"), note: "RIVAGE PM DSP engine with dual redundant supplies, 220 mm high.", source: "https://shop.solotech.com/en-uk/products/yamaha-dsp-rx-ex-dsp-engine" }),
  // ---- BSS
  g({ brand: "BSS", name: "Soundweb London BLU-800", ru: 1, watts: 35, kg: 4.1, kind: kind("audio"), note: "Under 35 VA. The weight is the maker's estimate.", source: "https://www.leisuretec.co.uk/product/blu800-soundweb-london-chassis-only-1u-webbss00001/NWM5YS9CTFU4MDAgRGF0YXNoZWV0LnBkZg==" }),
  g({ brand: "BSS", name: "Soundweb London BLU-806", ru: 1, watts: 35, kg: 4.1, kind: kind("audio"), note: "Specifications as the BLU-800 with Dante primary and secondary ports. The weight is the maker's estimate for the BLU-800.", source: "https://www.leisuretec.co.uk/product/blu800-soundweb-london-chassis-only-1u-webbss00001/NWM5YS9CTFU4MDAgRGF0YXNoZWV0LnBkZg==", ports: run("ethernet", "io", "rear", 2, "Dante") }),
  // ---- Biamp
  g({ brand: "Biamp", name: "TesiraFORTÉ DAN AI", ru: 1, watts: 35, kg: 3.63, kind: kind("audio"), note: "12 analog in, 8 analog out and Dante. Under 35 W.", source: "https://www.proacousticsusa.com/biamp-tesiraforte-dan-ai-digital-audio-server-dante.html" }),
  // ---- Avid
  g({ brand: "Avid", name: "VENUE Stage 64 (48x8)", ru: 10, watts: 0, kg: 39, kind: kind("audio"), note: "Stage rack with dual redundant supplies. The listing gives no power draw.", source: "https://empirepro.com/avid-venue-stage-64-stage-rack-48x8" }),
  // ---- Focusrite
  g({ brand: "Focusrite", name: "RedNet MP8R", ru: 1, watts: 30, kg: 5.75, kind: kind("audio"), note: "30 VA. Needs at least 440 mm of rack depth.", source: "https://manualshive.com/en/manual/focusrite/rednet-mp8r/2314543?page=12" }),
  // ---- Lawo
  g({ brand: "Lawo", name: "A__UHD Core", ru: 1, watts: 220, kg: 7, kind: kind("audio"), note: "IP audio engine, 1RU. Lawo quotes 220 W and 7 kg.", source: "https://lawo.com/a__uhd-core/" }),
  // ---- Klark Teknik
  g({ brand: "Klark Teknik", name: "DN9650", ru: 1, watts: 50, kg: 5.1, kind: kind("audio"), note: `Network bridge. Under 50 W. 3 x AES50 etherCON and 1 control port. ${SIDES}`, source: "https://www.fullcompass.com/common/files/23782-KlarkTeknikDN9650Brochure.pdf", ports: [...run("ethernet", "io", "rear", 3, "AES50"), ...run("ethernet", "io", "rear", 1, "Control")] }),
  // ---- Midas
  g({ brand: "Midas", name: "DL16", ru: 2, watts: 0, kg: 0, kind: kind("audio"), note: `16 mic in and 8 line out. The sheets give no weight or power draw. ${SIDES}`, source: "https://www.markertek.com/Attachments/Specifications/Midas/DL16-Specifications.pdf", ports: [...run("xlr", "in", "rear", 16, "In"), ...run("xlr", "out", "rear", 8, "Out")] }),

  // ---- Christie
  g({ brand: "Christie", name: "Spyder-S", ru: 1, watts: 0, kg: 3.85, kind: kind("video"), note: "Compositor, 43.94 mm high, up to 3.85 kg. The sheet gives no power figure here.", source: "https://www.christiedigital.com/globalassets/resources/public/spyder-s-data-sheet.pdf" }),
  // ---- AJA
  g({ brand: "AJA", name: "KUMO 1616-12G", ru: 1, watts: 0, kg: 0, kind: kind("video"), note: "16 x 16 12G-SDI router. The sheets I found gave no weight or power for this model.", source: "https://www.fullcompass.com/prod/547384-aja-kumo-1616-12g-compact-16x16-12g-sdi-router", ports: [...run("sdi", "in", "rear", 16, "In"), ...run("sdi", "out", "rear", 16, "Out")] }),
  g({ brand: "AJA", name: "KUMO 3232-12G", ru: 2, watts: 20, kg: 2.1, kind: kind("video"), note: "32 x 32 12G-SDI router. 20 W typical on an external supply.", source: "https://www.markertek.com/Attachments/Specifications/AJAVIDEO/KUMO 3232-12G-Specifications.pdf", ports: [...run("sdi", "in", "rear", 32, "In"), ...run("sdi", "out", "rear", 32, "Out")] }),
  // ---- Roland
  g({ brand: "Roland", name: "V-1200HD", ru: 3, watts: 0, kg: 9, kind: kind("video"), note: "2 M/E video switcher, EIA 3U. The sheets give no power draw. Discontinued.", source: "https://proav.roland.com/products/v-1200hd" }),
  // ---- Colorlight
  g({ brand: "Colorlight", name: "Z6 Pro", ru: 2, watts: 150, kg: 9.64, kind: kind("video"), note: "LED controller with four 10G fibre outputs. Rated 150 W with all cards fitted.", source: "https://led-mall.com/specifications/Z6_PRO-Specification_V1.2.pdf" }),
  // ---- Megapixel VR
  g({ brand: "Megapixel VR", name: "HELIOS", ru: 1, watts: A230(3), kg: 5.7, kind: kind("video"), note: "LED processing platform with redundant supplies. Rated 3 A, so watts here is that rating at 230 V and real draw will be lower.", source: "https://cdn01.4wall.com/cms/rentals/files/f63616c4b2b813.pdf" }),
  // ---- disguise
  g({ brand: "disguise", name: "vx 2", ru: 4, watts: 600, kg: 16.5, kind: kind("video"), note: "178 mm high. The maker lists 600 VA at 240 V as the maximum.", source: "https://www.disguise.one/media/9055/spec_sheets_vx2.pdf" }),
  g({ brand: "disguise", name: "vx 2+", ru: 4, watts: 655, kg: 14.4, kind: kind("video"), note: "178 mm high. Peak power 655 W.", source: "https://disguise.one/sites/default/files/2023-11/Product_Disguise%20VX%202+%20Spec%20Sheet.pdf" }),
  g({ brand: "disguise", name: "gx 3", ru: 4, watts: 700, kg: 17.7, kind: kind("video"), note: "Peak power 700 W with a powerCON TRUE1 input.", source: "https://disguise.one/sites/default/files/2025-04/Disguise%20GX%203%20spec%20sheet.pdf" }),
  g({ brand: "disguise", name: "EX 3+", ru: 2, watts: 332, kg: 11.5, kind: kind("video"), note: "Peak power 332 W with a powerCON TRUE1 input.", source: "https://www.disguise.one/sites/default/files/2024-05/EX%203%2B%20technical%20specs_1.pdf" }),
  g({ brand: "disguise", name: "EX 3", ru: 2, watts: 485, kg: 0, kind: kind("video"), note: "2U rack mount. The sheet lists 485 W. Its weight line is unclear, so enter yours.", source: "https://www.disguise.one/sites/default/files/2024-04/Products_Disguise%20EX%203%20specs%20and%20playback.pdf" }),
  // ---- Extron
  g({ brand: "Extron", name: "DTP CrossPoint 108 4K", ru: 2, watts: 0, kg: 5, kind: kind("video"), note: "10 x 8 presentation matrix switcher, 88 mm high. Weight is approximate and the page gives no power draw.", source: "https://creationnetworks.net/products/extron-dtp-crosspoint-108-4k-10x8-4k-60-hdmi-to-dtp-presentation-matrix-switcher" }),

  // ---- Ubiquiti
  g({ brand: "Ubiquiti", name: "UniFi USW-Pro-48-PoE", ru: 1, watts: 60, kg: 6.26, kind: kind("network"), note: "48 x 1G (40 PoE+, 8 PoE++) and 4 x SFP+. 60 W without PoE output, 600 W PoE budget. Weight is 13.8 lb from a reseller listing.", source: "https://mx.store.ui.com/products/usw-pro-48-poe", ports: [...run("ethernet", "io", "front", 48, "RJ45"), ...run("fibre", "io", "front", 4, "SFP+")] }),
  g({ brand: "Ubiquiti", name: "UniFi USW-48-PoE", ru: 1, watts: 45, kg: 4.52, kind: kind("network"), note: "48 x 1G and 4 x SFP, 195 W PoE budget. 45 W without PoE output.", source: "https://telecom-shop.rt.ru/public/product/647/files/USW48POE_EN.html", ports: [...run("ethernet", "io", "front", 48, "RJ45"), ...run("fibre", "io", "front", 4, "SFP")] }),
  g({ brand: "Ubiquiti", name: "UniFi US-24", ru: 1, watts: 24, kg: 2.6, kind: kind("network"), note: "Managed 24-port switch. Maximum 24 W, weight with the rack brackets.", source: "https://dl.ubnt.com/qsg/US-24_US-48/US-24_US-48_EN.html" }),
  // ---- Luminex
  g({ brand: "Luminex", name: "GigaCore 30i", ru: 1, watts: 50, kg: 4.56, kind: kind("network"), note: "24 x RJ45 and 6 x SFP+. 50 W without PoE, up to 1050 W with PoE and both supplies. Weight is with one 100 W supply.", source: "https://luminex.be/?p=14442", ports: [...run("ethernet", "io", "front", 24, "RJ45"), ...run("fibre", "io", "front", 6, "SFP+")] }),
  g({ brand: "Luminex", name: "GigaCore 16Xt", ru: 1, watts: 30, kg: 3, kind: kind("network"), note: `12 etherCON ports. 30 W, or 180 W with PoE. Discontinued. ${SIDES}`, source: "https://shop.solotech.com/products/luminex-gigacore-16xt-network-switch", ports: run("ethernet", "io", "front", 12, "etherCON") }),
  g({ brand: "Luminex", name: "GigaCore S30-I", ru: 1, watts: 0, kg: 3.36, kind: kind("network"), note: "Preliminary sheet, 24 RJ45 and 6 SFP, 300 W PoE budget. No power draw is given.", source: "https://www.luminex.be/wp-content/uploads/2026/06/Product-specification-sheet-GigaCore-S30-I-v1.0.1.pdf" }),

  // ---- ETC
  g({ brand: "ETC", name: "Eos Apex Processor", ru: 2, watts: 0, kg: 0, kind: kind("lighting"), note: "2U rack-mount Eos processor, 24,576 outputs. The sheet text I could read gave no weight or power.", source: "https://www.fullcompass.com/common/files/63016-ApexProcessorDatasheet.pdf" }),
  // ---- Enttec
  g({ brand: "Enttec", name: "Datagate MK2", ru: 1, watts: 0, kg: 0, kind: kind("lighting"), note: `8 bi-directional RDM DMX ports and 1 Ethernet. 1U. The listing gives no weight or power. ${SIDES}`, source: "https://www.fullcompass.com/prod/236228-enttec-datagate-mk2-dmx-network-management-device-8-bi-directional-dmx-ports-and-ethernet-port", ports: [...run("dmx", "io", "rear", 8, "DMX"), ...run("ethernet", "io", "rear", 1, "Net")] }),
  g({ brand: "Enttec", name: "Storm 24", ru: 1, watts: 0, kg: 0, kind: kind("lighting"), note: "24 universes of DMX on RJ45 outputs, 1U. The listing gives no weight or power.", source: "https://www.fullcompass.com/prod/512688-enttec-storm-24-ethernet-to-dmx512-converter", ports: run("dmx", "out", "rear", 24, "DMX") }),

  // ---- Furman
  g({ brand: "Furman", name: "M-8x2", ru: 1, watts: 0, kg: 2.2, kind: kind("power"), note: "15 A conditioner, 8 rear and 1 front outlet. Passes power through, so leave watts at 0.", source: "https://cdn.shopify.com/s/files/1/0884/1006/3168/files/m-8x_datasheet.pdf" }),
  g({ brand: "Furman", name: "M-8Lx", ru: 1, watts: 0, kg: 2.7, kind: kind("power"), note: "15 A conditioner with two rack lights. Passes power through, so leave watts at 0.", source: "https://cdn.shopify.com/s/files/1/0884/1006/3168/files/m-8x_datasheet.pdf" }),
  g({ brand: "Furman", name: "PS-8R", ru: 1, watts: 0, kg: 2.7, kind: kind("power"), note: "15 A conditioner and 3-step sequencer. Passes power through, so leave watts at 0.", source: "https://www.bhphotovideo.com/c/product/122766-REG/Furman_PS_8R_PS_8R_8_Outlet_Power_Conditioner.html" }),
  // ---- Tripp Lite
  g({ brand: "Tripp Lite", name: "PDU1215", ru: 1, watts: 0, kg: 2.4, kind: kind("power"), note: "1U PDU, 13 outlets, 1.8 kW at 120 V. Passes power through, so leave watts at 0.", source: "https://www.eaton.com/mx/es-mx/skuPage.PDU1215.html" }),

  // ---- Middle Atlantic
  g({ brand: "Middle Atlantic", name: "U1V vented shelf", ru: 1, watts: 0, kg: 0, kind: kind("panel"), note: "1RU vented utility shelf, 35 lb load. The page gives no shelf weight.", source: "https://www.bhphotovideo.com/c/product/970623-REG/middle_atlantic_u1v_universal_vented_rack.html/overview" }),
  g({ brand: "Middle Atlantic", name: "U2V vented shelf", ru: 2, watts: 0, kg: 0, kind: kind("panel"), note: "2RU vented shelf, 50 lb load. The maker gives no shelf weight.", source: "https://www.bhphotovideo.com/c/product/623132-REG/Middle_Atlantic_U2V_U2V_Vented_Universal_Rackshelf.html" }),
  g({ brand: "Middle Atlantic", name: "UFA-14.5 small device shelf", ru: 1, watts: 0, kg: 0, kind: kind("panel"), note: "1RU shelf, 25 lb load. The page gives no shelf weight.", source: "https://www.adorama.com/middle-atlantic-ufa-14-5-1ru-small-device-rackshelf/p/mdufa145" }),
  // ================= Half-width gear =================
  g({ brand: "Shure", name: "QLXD4", half: true, ru: 1, watts: 5, kg: 0.78, kind: kind("audio"), note: "Half-rack single-channel receiver. Runs from an external 12 V DC 0.4 A supply, so watts is that rounded up. Two of them fit side by side with the rack kit.", source: "https://www.proacousticsusa.com/shure-qlxd4-digital-wireless-receiver.html", ports: [...run("xlr", "out", "rear", 1, "Out"), ...run("ethernet", "io", "rear", 1, "Net")] }),
  g({ brand: "Shure", name: "ULXD4", half: true, ru: 1, watts: 9, kg: 0.9, kind: kind("audio"), note: "Half-rack single-channel receiver, without antennas. External 15 V DC 0.6 A supply, so watts is that current times voltage.", source: "https://www.fullcompass.com/common/files/20379-ULXDBrochure.pdf", ports: [...run("xlr", "out", "rear", 1, "Out"), ...run("ethernet", "io", "rear", 1, "Net")] }),
  g({ brand: "QSC", name: "Q-SYS Core 8 Flex", half: true, ru: 1, watts: 40, kg: 1.8, kind: kind("audio"), note: "1U half-width, 8 flex analog channels, 40 W typical. Net weight is about 1.8 kg and the rack hardware adds a little.", source: "https://in.qsys.com/index.php?id=16791", ports: run("other", "io", "rear", 8, "Flex") }),
  g({ brand: "Enttec", name: "Storm 10", half: true, ru: 1, watts: 0, kg: 0.46, kind: kind("lighting"), note: "10 universes of DMX out on RJ45, 1U half-width. The listing gives no power figure.", source: "https://www.fullcompass.com/prod/618129-enttec-storm10-10-universe-ethernet-to-dmx-to-dmx-rdm-converter", ports: run("dmx", "out", "rear", 10, "DMX") }),
  g({ brand: "Enttec", name: "Storm 8", half: true, ru: 1, watts: 0, kg: 0, kind: kind("lighting"), note: "8 universes of DMX out on RJ45 and one etherCON, 1U half-width. Discontinued. The datasheet text I could read gives no weight or power.", source: "https://cdn.enttec.com/pdf/assets/70056/70056_STORM_8_USER_MANUAL.pdf", ports: [...run("dmx", "out", "rear", 8, "DMX"), ...run("ethernet", "io", "rear", 1, "Net")] }),
  // ---- Novastar, Brompton, Ross Carbonite and Blackmagic (batch 3)
  g({ brand: "Novastar", name: "MX40 Pro", ru: 2, watts: 0, kg: 7.5, kind: kind("video"), note: "COEX all-in-one LED controller with 20 Gigabit Ethernet outputs. The 2U height and 7.5 kg are from retailer listings. The maker's sheets I could read give no power figure, and the inputs are not listed here.", source: "https://skv.lighting/wp-content/uploads/2024/07/MX40-Pro-LED-Display-Controller-Specifications-V1.4.0.pdf", ports: [...run("ethernet", "out", "rear", 20, "Out")] }),
  g({ brand: "Novastar", name: "MX20", ru: 1, watts: 50, kg: 4.5, kind: kind("video"), note: "COEX all-in-one LED controller, 49.9 mm high. Maximum power and weight are from B&H, the 1U rack or desk mounting is from Chauvet. Connector counts are not listed here.", source: "https://www.bhphotovideo.com/c/product/1865468-REG/novastar_mx20_controller.html" }),
  g({ brand: "Novastar", name: "MX2000 Pro", ru: 2, watts: 260, kg: 11.1, kind: kind("video"), note: "Modular COEX controller with 2 input and 2 output card slots. 260 W is for a fully fitted system and 11.1 kg is the chassis alone (12 to 13 kg with cards). The input cards are 4 x HDMI 2.0 (4K) or 2 x DP 1.4 (8K). Ports depend on the cards, so none are listed.", source: "https://www.sonovente.com/en-gb/novastar-mx2000-pro-p127078.html" }),
  g({ brand: "Novastar", name: "MX6000 Pro", ru: 6, watts: 820, kg: 21.5, kind: kind("video"), note: "Modular 8K COEX controller with up to 8 input and 8 output cards. 820 W is for a fully fitted system and 21.5 kg is the chassis without cards. Ports depend on the cards, so none are listed.", source: "https://www.sonovente.com/en-gb/novastar-mx6000-pro-p127068.html" }),
  g({ brand: "Novastar", name: "CX80 Pro", ru: 2, watts: 170, kg: 10.5, kind: kind("video"), note: "Modular 8K COEX controller. Inputs are as listed by the retailer, and the output cards fitted decide the Ethernet outputs, so none are listed.", source: "https://www.sonovente.com/en-gb/novastar-cx80-pro-p127058.html", ports: [...run("hdmi", "in", "rear", 4, "HDMI in"), ...run("sdi", "in", "rear", 4, "SDI in"), ...run("ethernet", "io", "rear", 2, "Control")] }),
  g({ brand: "Novastar", name: "VX16s", ru: 2, watts: 70, kg: 6.22, kind: kind("video"), note: "All-in-one controller, 94.6 mm high with feet, so counted as 2U. Connector counts are not listed here.", source: "https://www.procom-me.com/wp-content/uploads/2023/02/VX16s-All-in-One-Controller-Specifications-V1_0_0.pdf" }),
  g({ brand: "Novastar", name: "VX1000 Pro", ru: 1, watts: 44, kg: 3.9, kind: kind("video"), note: "All-in-one controller, 44 mm high. Rated power is from the maker, weight and height from a retailer. Connector counts are not listed here.", source: "https://manuals.plus/m/8e0a22850348a3d5645d848b96bead5e19b7e19d975076747ed498ce29c3d31b" }),
  g({ brand: "Novastar", name: "VX600 Pro", ru: 1, watts: 43, kg: 3.9, kind: kind("video"), note: "All-in-one controller, 50.1 mm high. Rated power 43 W, though one dealer lists 41 W. Connector counts are not listed here.", source: "https://avlgear.com/collections/novastar/products/novastar-vx600-pro-4k-all-in-one-led-video-controller" }),
  g({ brand: "Novastar", name: "VX600", ru: 1, watts: 28, kg: 4, kind: kind("video"), note: "All-in-one controller, 50.1 mm high. Rated power 28 W, though one dealer lists 35 W. Outputs are 6 RJ45, 2 x 10G optical and a monitor HDMI. Inputs are not listed here.", source: "https://www.markertek.com/product/nva-vx600/novastar-vx600-all-in-one-video-processing-controller-with-6x-rj45-2x-10g-opt-1x-hdmi1-3-outputs", ports: [...run("ethernet", "out", "rear", 6, "Out"), ...run("fibre", "out", "rear", 2, "10G opt"), ...run("hdmi", "out", "rear", 1, "HDMI mon")] }),
  g({ brand: "Novastar", name: "VX400s", ru: 1, watts: 35, kg: 2.55, kind: kind("video"), note: "All-in-one controller, 44.7 mm high. Connector counts are not listed here.", source: "https://cdn.shopify.com/s/files/1/0150/7190/3844/files/VX400s_LED_Display_Controller_Specifications.pdf" }),
  g({ brand: "Novastar", name: "VX6s", ru: 1, watts: 65, kg: 2.71, kind: kind("video"), note: "All-in-one controller in a 1U chassis, 45 mm high. Connector counts are not listed here.", source: "https://shop.ccisolutions.com/StoreFront/jsp/pdf/NOV-VX6S_specifications.pdf" }),
  g({ brand: "Novastar", name: "NovaPro UHD Jr", ru: 3, watts: 70, kg: 6.3, kind: kind("video"), note: "All-in-one controller in a 3U chassis, 70 W maximum. Four DVI, one HDMI 2.0 and one DP 1.2 in. The 16 Ethernet and 4 fibre outputs are from a dealer listing.", source: "https://kpodj.com/novapro-uhd-jr-processor-p-110849", ports: [...run("other", "in", "rear", 4, "DVI in"), ...run("hdmi", "in", "rear", 1, "HDMI in"), ...run("displayport", "in", "rear", 1, "DP in"), ...run("ethernet", "out", "rear", 16, "Out"), ...run("fibre", "out", "rear", 4, "Fibre out")] }),
  g({ brand: "Novastar", name: "NovaPro UHD", ru: 4, watts: A230(3.5), kg: 21, kind: kind("video"), note: `Large all-in-one controller in a 4U chassis with dual power connectors. ${AMPS} The maker lists 7.2 A at the low end of the range and 3.5 A at the high end. Connector counts are not listed here.`, source: "https://shop.ccisolutions.com/StoreFront/jsp/pdf/NOV-NOVAPROUHD_specifications.pdf" }),
  g({ brand: "Novastar", name: "MCTRL700", ru: 1, watts: 12, kg: 2.6, kind: kind("video"), note: "LED controller with HDMI 1.3 and single-link DVI in and six Gigabit Ethernet out. Rated 12 W.", source: "https://manuals.plus/m/9ebb69c7bc4e6695c92c60982fc19fbad1e2f959d5dff4c7fa424c6b94c03087.pdf", ports: [...run("hdmi", "in", "rear", 1, "HDMI in"), ...run("other", "in", "rear", 1, "DVI in"), ...run("ethernet", "out", "rear", 6, "Out")] }),
  // ---- Brompton Tessera
  g({ brand: "Brompton", name: "Tessera XD", ru: 2, watts: 0, kg: 0, kind: kind("video"), note: "10G data distribution unit for the SX40. Two 10G Tessera inputs (copper or single-mode fibre, one can be a thru) and ten 1G etherCON outputs. The sheets I could read give no weight or power.", source: "https://manualmachine.com/brompton/tesseram2/23112199-user-manual", ports: [...run("ethernet", "in", "rear", 2, "10G in"), ...run("ethernet", "out", "rear", 10, "Out")] }),
  g({ brand: "Brompton", name: "Tessera S8", ru: 2, watts: A230(0.6), kg: 7.5, kind: kind("video"), note: "LED processor, 88.9 mm high. The maker gives 0.6 to 1.2 A across 100 to 240 V, so watts here is 0.6 A at 230 V. DisplayPort in, 8 RJ45 out and a management port. Max capacity 4.5 million pixels.", source: "https://www.scan.co.uk/products/brompton-technology-tessera-s8-led-processor", ports: [...run("displayport", "in", "rear", 1, "DP in"), ...run("ethernet", "out", "rear", 8, "Out"), ...run("ethernet", "io", "rear", 1, "Mgmt")] }),
  g({ brand: "Brompton", name: "Tessera S4", ru: 1, watts: 0, kg: 3.1, kind: kind("video"), note: "LED processor, 44.5 mm high. DVI-D in with a thru, four 1G outputs and a management port. The sheets I could read give no power figure.", source: "https://globaltrendpro.com/wp-content/uploads/2022/11/Brompton-S4-Data-Sheet.pdf", ports: [...run("other", "in", "rear", 1, "DVI-D in"), ...run("ethernet", "out", "rear", 4, "Out"), ...run("ethernet", "io", "rear", 1, "Mgmt")] }),
  g({ brand: "Brompton", name: "Tessera T1", ru: 1, watts: 0, kg: 3.1, kind: kind("video"), note: "LED processor, 44.5 mm high. DVI-D in with a thru, DMX in, one 1G output and a management port. The sheets I could read give no power figure.", source: "https://usedlighting.com/58201/brompton-tessera-t1-led-processor", ports: [...run("other", "in", "rear", 1, "DVI-D in"), ...run("dmx", "in", "rear", 1, "DMX in"), ...run("ethernet", "out", "rear", 1, "Out"), ...run("ethernet", "io", "rear", 1, "Mgmt")] }),
  // ---- Ross Video Carbonite
  g({ brand: "Ross Video", name: "Carbonite Ultra", ru: 1, watts: 114, kg: 5.9, kind: kind("video"), note: "Production switcher frame, 114 W at 15 V. In UHD mode it has 18 SDI in and 11 out.", source: "https://www.rossvideo.com/live-production/production-switchers/carbonite-ultra/specifications/", ports: [...run("sdi", "in", "rear", 24, "In"), ...run("sdi", "out", "rear", 12, "Out")] }),
  g({ brand: "Ross Video", name: "Carbonite Ultra Solo", ru: 1, watts: 0, kg: 0, kind: kind("video"), note: "Compact UHD switcher in a 1U chassis, 12 inputs and 6 outputs. It takes a separate power supply and the sources I found give no power or weight.", source: "https://www.rossvideo.com/products/production-switchers/carbonite-ultra/", ports: [...run("sdi", "in", "rear", 12, "In"), ...run("sdi", "out", "rear", 6, "Out")] }),
  g({ brand: "Ross Video", name: "Carbonite Ultra 60", ru: 3, watts: 0, kg: 0, kind: kind("video"), note: "Modular 3RU frame. The base engine has 12 SDI in and 4 out. Each I/O board adds 24 in and 8 out, and two fit, for up to 60 in and 25 out. Ross lists no power or weight in the sources I found.", source: "https://www.rossvideo.com/products/production-switchers/carbonite-ultra-60/", ports: [...run("sdi", "in", "rear", 12, "In"), ...run("sdi", "out", "rear", 4, "Out")] }),
  g({ brand: "Ross Video", name: "Carbonite Black", ru: 2, watts: 120, kg: 7.03, kind: kind("video"), note: "2RU production switcher, 120 W. The page runs footnote marks into the SDI counts, so no ports are listed.", source: "https://www.rossvideo.com/live-production/production-switchers/carbonite-black/specifications" }),
  g({ brand: "Ross Video", name: "Carbonite Black Plus", ru: 2, watts: 180, kg: 7.03, kind: kind("video"), note: "2RU production switcher, 180 W. The page runs footnote marks into the SDI counts, so no ports are listed.", source: "https://www.rossvideo.com/live-production/production-switchers/carbonite-black/specifications" }),
  g({ brand: "Ross Video", name: "Carbonite Black Plus 12G", ru: 2, watts: 206, kg: 7.03, kind: kind("video"), note: "2RU production switcher, 206 W. The page runs footnote marks into the SDI counts, so no ports are listed.", source: "https://www.rossvideo.com/live-production/production-switchers/carbonite-black/specifications" }),
  // ---- Blackmagic Design
  g({ brand: "Blackmagic Design", name: "ATEM Constellation 8K", ru: 2, watts: 300, kg: 0, kind: kind("video"), note: "40 SDI inputs and 28 outputs (10 and 7 in 8K mode). Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/products/atemconstellation8k/techspecs", ports: [...run("sdi", "in", "rear", 40, "In"), ...run("sdi", "out", "rear", 28, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 4 M/E Constellation 4K", ru: 2, watts: 255, kg: 0, kind: kind("video"), note: "40 SDI inputs and 28 outputs. The page gives no weight.", source: "https://www.blackmagicdesign.com/products/atemconstellation/techspecs", ports: [...run("sdi", "in", "rear", 40, "In"), ...run("sdi", "out", "rear", 28, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 2 M/E Constellation 4K", ru: 1, watts: 140, kg: 0, kind: kind("video"), note: "20 inputs and 12 outputs. The page gives no weight.", source: "https://www.blackmagicdesign.com/products/atemconstellation/techspecs", ports: [...run("sdi", "in", "rear", 20, "In"), ...run("sdi", "out", "rear", 12, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 1 M/E Constellation 4K", ru: 1, watts: 90, kg: 0, kind: kind("video"), note: "10 inputs and 6 outputs. It is 2/3 rack width, but the rack builder only does full or half width, so it is shown full width. The page gives no weight.", source: "https://www.blackmagicdesign.com/products/atemconstellation/techspecs", ports: [...run("sdi", "in", "rear", 10, "In"), ...run("sdi", "out", "rear", 6, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 4 M/E Constellation HD", ru: 2, watts: 147, kg: 0, kind: kind("video"), note: "40 inputs and 24 outputs. The maker's power figure is an estimate. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/atem/techspecs", ports: [...run("sdi", "in", "rear", 40, "In"), ...run("sdi", "out", "rear", 24, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 2 M/E Constellation HD", ru: 1, watts: 52, kg: 0, kind: kind("video"), note: "20 inputs and 12 outputs. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/atem/techspecs", ports: [...run("sdi", "in", "rear", 20, "In"), ...run("sdi", "out", "rear", 12, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM 1 M/E Constellation HD", ru: 1, watts: 36, kg: 0, kind: kind("video"), note: "10 inputs and 6 outputs. It is 2/3 rack width, but the rack builder only does full or half width, so it is shown full width. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/atem/techspecs", ports: [...run("sdi", "in", "rear", 10, "In"), ...run("sdi", "out", "rear", 6, "Out")] }),
  g({ brand: "Blackmagic Design", name: "ATEM Talkback Converter 4K", ru: 1, watts: 60, kg: 0, kind: kind("video"), note: "Less than 6 inches deep. 8 camera inputs plus 1 program input, and 8 camera outputs, 8 SDI outputs and 1 program loop-thru. Ports are not listed here.", source: "https://www.blackmagicdesign.com/developer/products/atem/techspecs" }),
  g({ brand: "Blackmagic Design", name: "HyperDeck Extreme 8K HDR", ru: 3, half: true, watts: 190, kg: 0, kind: kind("video"), note: "Half rack width, 3RU. 4 SDI in and 5 out (four 12G plus a 3G monitor out). Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/hyperdeck/techspecs", ports: [...run("sdi", "in", "rear", 4, "In"), ...run("sdi", "out", "rear", 5, "Out")] }),
  g({ brand: "Blackmagic Design", name: "HyperDeck Extreme 4K HDR", ru: 3, half: true, watts: 190, kg: 0, kind: kind("video"), note: "Half rack width, 3RU. 1 SDI in and 3 out (two 12G plus a 3G monitor out). Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/hyperdeck/techspecs", ports: [...run("sdi", "in", "rear", 1, "In"), ...run("sdi", "out", "rear", 3, "Out")] }),
  g({ brand: "Blackmagic Design", name: "HyperDeck Studio 4K Pro", ru: 1, watts: 100, kg: 0, kind: kind("video"), note: "1 SDI in and 2 out plus an SDI monitor output. Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/hyperdeck/techspecs", ports: [...run("sdi", "in", "rear", 1, "In"), ...run("sdi", "out", "rear", 3, "Out")] }),
  g({ brand: "Blackmagic Design", name: "HyperDeck Studio HD Pro", ru: 1, watts: 100, kg: 0, kind: kind("video"), note: "1 SDI in and 2 out plus an SDI monitor output. Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/hyperdeck/techspecs", ports: [...run("sdi", "in", "rear", 1, "In"), ...run("sdi", "out", "rear", 3, "Out")] }),
  g({ brand: "Blackmagic Design", name: "HyperDeck Studio HD Plus", ru: 1, half: true, watts: 100, kg: 0, kind: kind("video"), note: "Half rack width. 1 SDI in and 2 out plus an SDI monitor output. Maximum power. The page gives no weight.", source: "https://www.blackmagicdesign.com/developer/products/hyperdeck/techspecs", ports: [...run("sdi", "in", "rear", 1, "In"), ...run("sdi", "out", "rear", 3, "Out")] }),
  g({ brand: "Blackmagic Design", name: "Smart Videohub CleanSwitch 12x12", ru: 1, watts: 0, kg: 0, kind: kind("video"), note: "12 SDI in and 12 out. The page lists no power or weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs", ports: [...run("sdi", "in", "rear", 12, "In"), ...run("sdi", "out", "rear", 12, "Out")] }),
  g({ brand: "Blackmagic Design", name: "Videohub Smart Control Pro", ru: 1, watts: 0, kg: 0, kind: kind("video"), note: "Router control panel. The page lists no power or weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs" }),
  g({ brand: "Blackmagic Design", name: "Videohub Master Control Pro", ru: 1, watts: 0, kg: 0, kind: kind("video"), note: "Router control panel. The page lists no power or weight.", source: "https://www.blackmagicdesign.com/products/blackmagicvideohub/techspecs" }),
];

