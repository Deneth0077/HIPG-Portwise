import type { BlockCategory, Container, Shipment, YardBlock } from "./types";
import { YARD_BLOCKS, VESSELS } from "./port";
import {
  BAY_PITCH,
  BLOCK_BAYS,
  BLOCK_HALF_X,
  BLOCK_HALF_Z,
  BLOCK_ROWS,
  BLOCK_TIERS,
  CONTAINER_COLORS,
  CONTAINER_H,
  ROW_PITCH,
} from "./layout";

/** Deterministic PRNG so the yard looks identical on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface LineDef {
  prefix: string;
  line: string;
  colors: string[];
}

const LINES: LineDef[] = [
  { prefix: "SSLU", line: "Seastar Lines", colors: [CONTAINER_COLORS.orange, CONTAINER_COLORS.orange, CONTAINER_COLORS.sand] },
  { prefix: "MSKU", line: "Maersk", colors: [CONTAINER_COLORS.steel] },
  { prefix: "CMAU", line: "CMA CGM", colors: [CONTAINER_COLORS.navy] },
  { prefix: "EGHU", line: "Evergreen", colors: [CONTAINER_COLORS.moss] },
  { prefix: "HLXU", line: "Hapag-Lloyd", colors: [CONTAINER_COLORS.brick] },
  { prefix: "ONEU", line: "ONE", colors: [CONTAINER_COLORS.sand, CONTAINER_COLORS.navy] },
];

const IMPORT_CARGO = ["Electronic components", "Industrial machinery", "PP resin", "Fabric rolls", "Steel plate", "Paper rolls", "Auto parts", "Chemicals (non-hazardous)"];
const EXPORT_CARGO = ["Semiconductors", "Polymer resin", "Pharmaceuticals", "Lubricants", "Precision machinery", "Transshipment – furniture", "Specialty chemicals", "Transshipment – natural rubber"];
const REEFER_CARGO = ["Australian chilled beef", "Frozen shrimp", "Vaccines (+2 to +8 °C)", "Durian", "NZ dairy"];

const IMPORT_VESSELS = ["seastar-07", "seastar-07", "seastar-07", "pacific-harmony", "coral-bay", "orient-lotus"];
const EXPORT_VESSELS = ["merlion-star", "jade-river", "nordic-spirit", "blue-marlin", "asian-dawn", "jakarta-express"];

/** ISO 6346-like check digit for authentic-looking container numbers. */
function checkDigit(code: string): number {
  const map = (ch: string): number => {
    if (/[0-9]/.test(ch)) return Number(ch);
    const v = ch.charCodeAt(0) - 55;
    return v + Math.floor((v - 1) / 10);
  };
  let sum = 0;
  for (let i = 0; i < code.length; i++) sum += map(code[i]) * Math.pow(2, i);
  return (sum % 11) % 10;
}

export const FEATURED_CONTAINER_ID = "SSLU4820197";
export const FEATURED_BLOCK_ID = "L02";

export interface CustomContainerBlock {
  id: string;
  category: BlockCategory;
  x: number;
  z: number;
  width?: number;
  depth?: number;
  rotation?: number;
  fill?: number;
  containerRows?: number;
  bayStart?: number;
  bayStep?: number;
  bayDirection?: "ltr" | "rtl";
  customBayLabels?: string[];
  assigned20Count?: number;
  assigned40Count?: number;
  fortyFootBays?: string[];
}

export type RenderedContainer = Container & { rotY?: number; scaleX?: number };

export interface BayNumberingOptions {
  bayStart?: number;
  bayStep?: number;
  bayDirection?: "ltr" | "rtl";
  customBayLabels?: string[];
}

/** Computes the display bay label for each bay column (0 .. numBays - 1). */
export function computeBayLabels(numBays: number, opts?: BayNumberingOptions): string[] {
  const start = opts?.bayStart ?? 1;
  const step = opts?.bayStep ?? 2;
  const dir = opts?.bayDirection ?? "rtl";
  const validCustom = opts?.customBayLabels?.map((s) => s.trim()).filter(Boolean);

  return Array.from({ length: numBays }, (_, b) => {
    const override = validCustom?.[b];
    if (override) return override;
    const idx = dir === "rtl" ? numBays - 1 - b : b;
    const num = start + idx * step;
    return String(num).padStart(2, "0");
  });
}

/** Computes the number of bays and rows for a container yard block given its dimensions and optional overrides. */
export function computeBlockGrid(
  width: number,
  depth: number,
  containerRows?: number,
  customBayLabels?: string[],
): { numBays: number; numRows: number } {
  const validCustomCount = customBayLabels?.map((s) => s.trim()).filter(Boolean).length ?? 0;
  const autoBays = Math.max(2, Math.min(45, Math.floor((width - 0.8) / BAY_PITCH)));
  const numBays = validCustomCount > 0 ? Math.max(1, Math.min(45, validCustomCount)) : autoBays;
  const autoRows = Math.max(1, Math.floor((depth - 1.4) / ROW_PITCH));
  const numRows = containerRows !== undefined ? Math.max(1, Math.min(16, Math.round(containerRows))) : autoRows;
  return { numBays, numRows };
}

export function buildContainers(customBlocks?: CustomContainerBlock[]): RenderedContainer[] {
  const blocksToUse = customBlocks || YARD_BLOCKS;
  const out: RenderedContainer[] = [];
  const rand = mulberry32(20931);
  for (const block of blocksToUse) {
    const isContainerZone =
      block.category === "container" ||
      block.category === "dual_purpose" ||
      block.category === "import" ||
      block.category === "export" ||
      block.category === "reefer";
    if (!isContainerZone) continue;

    const customBlock = block as CustomContainerBlock;
    const bw = block.width ?? (BLOCK_HALF_X * 2);
    const bd = block.depth ?? (BLOCK_HALF_Z * 2);
    const { numBays, numRows } = computeBlockGrid(bw, bd, customBlock.containerRows, customBlock.customBayLabels);
    const bayLabels = computeBayLabels(numBays, customBlock);
    const halfX = (numBays * BAY_PITCH) / 2;
    const halfZ = (numRows * ROW_PITCH) / 2;
    const rotDeg = customBlock.rotation ?? 0;
    const rotRad = (rotDeg * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const isReefer = block.category === "reefer" || block.id === "CC0" || block.id === "C09";

    // Edge rows (row 0 and row numRows-1) max 5 high; middle rows max 6 high
    const rowMaxTier = (row: number) => (numRows > 2 && row > 0 && row < numRows - 1 ? 6 : 5);
    const maxPossibleTiers = 6;
    const occupied = Array.from({ length: numBays }, () =>
      Array.from({ length: numRows }, () => Array<boolean>(maxPossibleTiers).fill(false)),
    );

    const pushContainer = (
      bay: number,
      row: number,
      tier: number,
      is40: boolean,
      isFeatured: boolean,
    ) => {
      occupied[bay][row][tier] = true;
      if (is40 && bay + 1 < numBays) {
        occupied[bay + 1][row][tier] = true;
      }

      const bayLabel = bayLabels[bay] ?? String((bay + 1) * 2).padStart(2, "0");
      const bayNum = parseInt(bayLabel, 10) || (bay + 1) * 2;
      const line = isFeatured ? LINES[0] : isReefer ? LINES[0] : LINES[Math.floor(rand() * LINES.length)];
      const color = isReefer ? CONTAINER_COLORS.reefer : line.colors[Math.floor(rand() * line.colors.length)];
      const serial = isFeatured ? "482019" : String(Math.floor(100000 + rand() * 899999));
      const base = `${line.prefix}${serial}`;
      const digit = isFeatured ? 7 : checkDigit(base);
      const id = `${base}${digit}`;
      const cargoList = isReefer ? REEFER_CARGO : block.category === "export" ? EXPORT_CARGO : IMPORT_CARGO;
      const vesselPool = block.category === "export" ? EXPORT_VESSELS : IMPORT_VESSELS;
      const customsRoll = rand();
      const index = out.length;

      // 40' containers span 2 consecutive bays; 20' containers occupy 1 bay
      const localX = is40
        ? -halfX + BAY_PITCH * (bay + 1.0)
        : -halfX + BAY_PITCH * (bay + 0.5);
      const localZ = -halfZ + ROW_PITCH * (row + 0.5);
      const worldX = block.x + (localX * cosR - localZ * sinR);
      const worldZ = block.z + (localX * sinR + localZ * cosR);

      out.push({
        index,
        id,
        code: `${line.prefix} ${serial} ${digit}`,
        prefix: line.prefix,
        line: line.line,
        blockId: block.id,
        bay: bayNum,
        row: row + 1,
        tier: tier + 1,
        position: `${block.id}-${bayLabel}-${String(row + 1).padStart(2, "0")}-${tier + 1}`,
        x: worldX,
        y: CONTAINER_H * (tier + 0.5) + 0.06,
        z: worldZ,
        rotY: -rotRad,
        scaleX: is40 ? BAY_PITCH * 2 - 0.25 : 3.0,
        color: isFeatured ? CONTAINER_COLORS.orange : color,
        size: isReefer ? "40' RF" : is40 ? "40' HC" : "20' GP",
        category: isReefer ? "reefer" : block.category === "dual_purpose" ? "export" : "import",
        cargo: isFeatured ? "Electronic components" : cargoList[Math.floor(rand() * cargoList.length)],
        weight: isFeatured ? 24600 : Math.round((8 + rand() * 20) * 10) * 100,
        vesselId: isFeatured ? "seastar-07" : vesselPool[Math.floor(rand() * vesselPool.length)],
        customs: isFeatured ? "Cleared" : customsRoll > 0.45 ? "Cleared" : customsRoll > 0.18 ? "Declaring" : "Inspection hold",
        shipmentId: isFeatured ? "SHP-20931" : `SHP-${30000 + index}`,
      });
    };

    const hasExplicitAssignment =
      customBlock.assigned20Count !== undefined || customBlock.assigned40Count !== undefined;

    if (hasExplicitAssignment) {
      let rem40 = Math.max(0, Math.round(customBlock.assigned40Count ?? 0));
      let rem20 = Math.max(0, Math.round(customBlock.assigned20Count ?? 0));
      const designated40Set = new Set((customBlock.fortyFootBays ?? []).map((s) => s.trim()));

      // 1. Place 40' containers in designated bays first (taking 2 bays each)
      if (designated40Set.size > 0) {
        for (let bay = 0; bay < numBays - 1 && rem40 > 0; bay++) {
          if (!designated40Set.has(bayLabels[bay])) continue;
          for (let row = 0; row < numRows && rem40 > 0; row++) {
            const maxT = rowMaxTier(row);
            for (let tier = 0; tier < maxT && rem40 > 0; tier++) {
              if (!occupied[bay][row][tier] && !occupied[bay + 1][row][tier]) {
                pushContainer(bay, row, tier, true, false);
                rem40--;
              }
            }
          }
        }
      }

      // 2. Place remaining 40' containers across available 2-bay pairs
      for (let tier = 0; tier < maxPossibleTiers && rem40 > 0; tier++) {
        for (let row = 0; row < numRows && rem40 > 0; row++) {
          if (tier >= rowMaxTier(row)) continue;
          for (let bay = 0; bay < numBays - 1 && rem40 > 0; bay += 2) {
            if (!occupied[bay][row][tier] && !occupied[bay + 1][row][tier]) {
              pushContainer(bay, row, tier, true, false);
              rem40--;
            }
          }
        }
      }

      // 3. Place 20' containers in remaining single-bay slots
      for (let tier = 0; tier < maxPossibleTiers && rem20 > 0; tier++) {
        for (let row = 0; row < numRows && rem20 > 0; row++) {
          if (tier >= rowMaxTier(row)) continue;
          for (let bay = 0; bay < numBays && rem20 > 0; bay++) {
            if (!occupied[bay][row][tier]) {
              pushContainer(bay, row, tier, false, false);
              rem20--;
            }
          }
        }
      }
    } else {
      // Default procedural fill respecting 5-high edges, 6-high middle, and 2-bay 40' containers
      for (let bay = 0; bay < numBays; bay++) {
        for (let row = 0; row < numRows; row++) {
          const maxTiers = rowMaxTier(row);
          const isFeaturedStack = block.id === FEATURED_BLOCK_ID && bay === Math.floor(numBays / 2) && row === 1;
          const fillRatio = block.fill ?? 0.65;
          const noise = (rand() - 0.5) * 1.6;
          const minHeight = fillRatio >= 0.4 ? 1 : 0;
          let height = Math.round(fillRatio * maxTiers + noise);
          height = Math.max(minHeight, Math.min(maxTiers, height));
          if (isFeaturedStack) height = Math.max(height, 2);

          for (let tier = 0; tier < height; tier++) {
            if (occupied[bay][row][tier]) continue;
            const isFeatured = isFeaturedStack && tier === 1;
            const wants40 = !isFeatured && (isReefer || rand() > 0.45);
            const canFit40 = wants40 && bay + 1 < numBays && !occupied[bay + 1][row][tier];
            pushContainer(bay, row, tier, canFit40, isFeatured);
          }
        }
      }
    }
  }
  return out;
}

export const CONTAINERS: Container[] = buildContainers();

/** Containers grouped by block for fast per-block lookups. */
const byBlock = new Map<string, Container[]>();
for (const c of CONTAINERS) {
  const list = byBlock.get(c.blockId);
  if (list) list.push(c);
  else byBlock.set(c.blockId, [c]);
}

const containerMap = new Map<string, Container>(CONTAINERS.map((c) => [c.id, c]));

export const containerById = (id: string): Container | undefined => containerMap.get(id);

export const containersInBlock = (blockId: string): Container[] => byBlock.get(blockId) ?? [];

export const containersForVessel = (vesselId: string): Container[] => containersOfVessel(vesselId);

export function blockStats(block: YardBlock): { teu: number; count: number; customsHold: number } {
  const list = containersInBlock(block.id);
  return {
    teu: Math.round(block.fill * block.capacity),
    count: list.length,
    customsHold: list.filter((c) => c.customs !== "Cleared").length,
  };
}

const IMPORT_STEPS = ["Berthed", "Discharged", "In yard", "Customs", "Gate out", "Delivered"];
const EXPORT_STEPS = ["Picked up", "Gate in", "In yard", "Customs", "Loaded", "Sailed"];

const DESTINATIONS_IMPORT = [
  "Mirijjawila Export Processing Zone, Hambantota",
  "Peliyagoda Logistics Hub, Colombo",
  "Biyagama Free Trade Zone",
  "Katunayake Air Cargo Village",
  "Kandy Industrial Park",
  "Mattala Cargo Terminal",
];
const CONSIGNEES = [
  "Lanka Microelectronics PLC",
  "Southern Energy & Logistics Ltd",
  "Ceylon Auto Distribution Ltd",
  "Hambantota FTZ Industries",
  "Colombo Port Logistics Group",
  "Ceylon Tea & Rubber Exports",
  "Ruhunu Petrochemical Corp",
];
const DESTINATIONS_EXPORT: Record<string, string> = {
  "orient-lotus": "Jakarta, Indonesia",
  "merlion-star": "Kaohsiung, Taiwan",
  "jade-river": "Manila, Philippines",
  "nordic-spirit": "Rotterdam, Netherlands",
  "blue-marlin": "Busan, South Korea",
  "asian-dawn": "Shanghai, China",
  "jakarta-express": "Singapore Port",
};

const pad = (n: number): string => String(n).padStart(2, "0");
const fmtMin = (m: number): string => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.floor(m % 60))}`;

export const CURATED_SHIPMENTS: Shipment[] = [
  {
    id: "SHP-20931",
    direction: "import",
    containerIds: [FEATURED_CONTAINER_ID],
    vesselId: "seastar-07",
    destination: "Mirijjawila Export Processing Zone, Hambantota",
    consignee: "Lanka Microelectronics PLC",
    cargo: "Electronic components",
    sizeLabel: "1 container · 40' HC",
    steps: [
      { label: "Berthed", time: "06:15" },
      { label: "Discharged", time: "07:02" },
      { label: "In yard", time: "07:20" },
      { label: "Customs", time: "08:45" },
      { label: "Gate out · ETA", time: "09:52" },
      { label: "Delivered", time: "--:--" },
    ],
    current: 3,
    truckId: "XD4821K",
  },
];

/** Builds a deterministic journey for any yard container. */
function synthShipment(container: Container): Shipment {
  const rand = mulberry32(container.index * 97 + 13);
  const isExport = container.category === "export";
  const labels = isExport ? EXPORT_STEPS : IMPORT_STEPS;
  const current = container.customs === "Cleared" ? 4 : 3;
  const start = isExport ? 6 * 60 + Math.floor(rand() * 90) : 6 * 60 + 15;
  const gaps = [0, 30 + rand() * 30, 15 + rand() * 20, 60 + rand() * 60, 30 + rand() * 40, 60 + rand() * 60];
  let t = start;
  const steps = labels.map((label, i) => {
    t += gaps[i];
    if (i < current) return { label, time: fmtMin(t) };
    if (i === current) return { label, time: i === 3 ? "In progress" : fmtMin(t) };
    if (i === current + 1) return { label: `${label} · ETA`, time: fmtMin(t + 20) };
    return { label, time: "--:--" };
  });
  return {
    id: container.shipmentId,
    direction: isExport ? "export" : "import",
    containerIds: [container.id],
    vesselId: container.vesselId,
    destination: isExport ? DESTINATIONS_EXPORT[container.vesselId] ?? "Colombo, Sri Lanka" : DESTINATIONS_IMPORT[Math.floor(rand() * DESTINATIONS_IMPORT.length)],
    consignee: CONSIGNEES[Math.floor(rand() * CONSIGNEES.length)],
    cargo: container.cargo,
    sizeLabel: `1 container · ${container.size}`,
    steps,
    current,
  };
}

export function shipmentById(id: string): Shipment | undefined {
  const curated = CURATED_SHIPMENTS.find((s) => s.id === id);
  if (curated) return curated;
  const match = /^SHP-(\d+)$/.exec(id);
  if (!match) return undefined;
  const idx = Number(match[1]) - 30000;
  const container = CONTAINERS[idx];
  if (!container || container.shipmentId !== id) return undefined;
  return synthShipment(container);
}

/** A handful of shipments to offer in the shipment switcher. */
export const FEATURED_SHIPMENT_IDS: string[] = (() => {
  const ids = ["SHP-20931"];
  const pickBlocks = ["L01", "M02", "H01", "L03", "C01"];
  for (const b of pickBlocks) {
    const c = CONTAINERS.find((x) => x.blockId === b && x.tier === 1);
    if (c) ids.push(c.shipmentId);
  }
  return ids;
})();

const byVessel = new Map<string, Container[]>();
for (const c of CONTAINERS) {
  const list = byVessel.get(c.vesselId);
  if (list) list.push(c);
  else byVessel.set(c.vesselId, [c]);
}

export const categoryOfVessel = (vesselId: string): BlockCategory =>
  VESSELS.find((v) => v.id === vesselId)?.status === "loading" ? "export" : "import";

export const containersOfVessel = (vesselId: string): Container[] => byVessel.get(vesselId) ?? [];
