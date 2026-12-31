/** Starter racks, built from catalogue names. A name that is missing is skipped. */
export type RackExample = { id: string; title: string; blurb: string; ru: number; gear: string[] };

export const rackExamples: RackExample[] = [
  {
    id: "video",
    title: "LED video rack",
    blurb: "Switcher, router and LED processors with a network switch.",
    ru: 16,
    gear: ["Blackmagic Design ATEM 4 M/E Constellation 4K", "Blackmagic Design Videohub 80x80 12G", "Extron DTP CrossPoint 84 4K", "Novastar MX20", "Colorlight Z6", "Netgear M4250 GSM4230PX", "Blank panel 1U"],
  },
  {
    id: "audio",
    title: "Stage audio rack",
    blurb: "Stagebox, Dante switch, amps and wireless receivers.",
    ru: 24,
    gear: ["Yamaha Rio3224-D2", "Netgear M4250 GSM4230PX", "Sennheiser EW-DX EM 4 Dante", "Sennheiser EW-DX EM 4 Dante", "Crown XTi 4002", "Crown XTi 4002", "Lab.gruppen FP 10000Q"],
  },
  {
    id: "lighting",
    title: "Lighting data rack",
    blurb: "DMX nodes and a lighting network switch.",
    ru: 8,
    gear: ["Luminex GigaCore 20t", "Pathway Pathport Octo (PWPP RM P8)", "Pathway Pathport Quattro (PWPP RM P4)", "Netgear M4250 GSM4230PX"],
  },
];
