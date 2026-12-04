import { BAY_PITCH, CONTAINER_H, ROW_PITCH } from "@/data/layout";
import { hipgBlockById } from "@/data/hipgLayout";

export type Point2D = [number, number];

export interface RoadNode {
  id: string;
  x: number;
  z: number;
}

export interface YardSlotPosition {
  blockId: string;
  bay: number;
  row: number;
  tier: number;
  x: number;
  y: number;
  z: number;
  /** Nearest paved road X/Z where a Prime Mover stops to ground/pick the container. */
  accessPoint: Point2D;
}

/**
 * Core arterial road centerlines matching DEFAULT_HIPG_ROADS in roadRepository.ts.
 * Every node and edge lies strictly on paved asphalt corridors.
 */
const H_ROADS = [
  { id: "apronS", z: 16, minX: -528, maxX: 130 },
  { id: "mainBlvd", z: 62, minX: -528, maxX: 130 },
  { id: "interStack", z: 116, minX: -528, maxX: 130 },
  { id: "corr2", z: 162, minX: -528, maxX: 130 },
  { id: "southCirc", z: 242, minX: -528, maxX: 130 },
  { id: "eastTurn", z: 294, minX: -34, maxX: 130 },
] as const;

const V_ROADS = [
  { id: "westPerim", x: -528, minZ: 16, maxZ: 242 },
  { id: "westSpine", x: -362, minZ: 16, maxZ: 242 },
  { id: "mainSpine", x: -198, minZ: 16, maxZ: 242 },
  { id: "basinWestLink", x: -165, minZ: -144, maxZ: 16 },
  { id: "eastSpine", x: -34, minZ: 16, maxZ: 294 },
  { id: "eastQuay", x: 130, minZ: 16, maxZ: 294 },
] as const;

interface Graph {
  nodes: Map<string, RoadNode>;
  adj: Map<string, Array<{ to: string; weight: number }>>;
}

let cachedGraph: Graph | null = null;

function buildRoadGraph(): Graph {
  if (cachedGraph) return cachedGraph;
  const nodes = new Map<string, RoadNode>();
  const adj = new Map<string, Array<{ to: string; weight: number }>>();

  const addNode = (id: string, x: number, z: number) => {
    if (!nodes.has(id)) {
      nodes.set(id, { id, x, z });
      adj.set(id, []);
    }
  };

  const addEdge = (a: string, b: string) => {
    const na = nodes.get(a);
    const nb = nodes.get(b);
    if (!na || !nb || a === b) return;
    const w = Math.hypot(nb.x - na.x, nb.z - na.z);
    if (!adj.get(a)!.some((e) => e.to === b)) adj.get(a)!.push({ to: b, weight: w });
    if (!adj.get(b)!.some((e) => e.to === a)) adj.get(b)!.push({ to: a, weight: w });
  };

  // Create intersection nodes and horizontal edges
  for (const h of H_ROADS) {
    const rowNodes: RoadNode[] = [];
    for (const v of V_ROADS) {
      if (v.x >= h.minX && v.x <= h.maxX && h.z >= v.minZ && h.z <= v.maxZ) {
        const id = `${v.id}:${h.id}`;
        addNode(id, v.x, h.z);
        rowNodes.push(nodes.get(id)!);
      }
    }
    rowNodes.sort((a, b) => a.x - b.x);
    for (let i = 0; i < rowNodes.length - 1; i++) {
      addEdge(rowNodes[i].id, rowNodes[i + 1].id);
    }
  }

  // Create vertical edges
  for (const v of V_ROADS) {
    const colNodes: RoadNode[] = [];
    for (const n of nodes.values()) {
      if (Math.abs(n.x - v.x) < 0.01 && n.z >= v.minZ && n.z <= v.maxZ) {
        colNodes.push(n);
      }
    }
    colNodes.sort((a, b) => a.z - b.z);
    for (let i = 0; i < colNodes.length - 1; i++) {
      addEdge(colNodes[i].id, colNodes[i + 1].id);
    }
  }

  // Add Western Basin Berth 08 crane road nodes along basinWestLink (x = -165)
  const b8Nodes: Array<[string, number]> = [
    ["basinWestLink:sts13", -118],
    ["basinWestLink:sts14", -144],
  ];
  let prevB8 = "basinWestLink:apronS";
  for (const [id, z] of b8Nodes) {
    addNode(id, -165, z);
    addEdge(prevB8, id);
    prevB8 = id;
  }

  cachedGraph = { nodes, adj };
  return cachedGraph;
}

/** Projects an arbitrary [x, z] point onto the nearest paved road segment centerline. */
function snapToRoad(p: Point2D): { x: number; z: number; roadNodes: string[] } {
  const g = buildRoadGraph();
  let bestDist = Infinity;
  let bestX = p[0];
  let bestZ = p[1];
  let bestPair: [string, string] = ["eastQuay:mainBlvd", "eastQuay:mainBlvd"];

  for (const [aId, edges] of g.adj.entries()) {
    const a = g.nodes.get(aId)!;
    for (const e of edges) {
      const b = g.nodes.get(e.to)!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((p[0] - a.x) * dx + (p[1] - a.z) * dz) / lenSq)) : 0;
      const px = a.x + t * dx;
      const pz = a.z + t * dz;
      const d = Math.hypot(p[0] - px, p[1] - pz);
      if (d < bestDist) {
        bestDist = d;
        bestX = px;
        bestZ = pz;
        bestPair = [aId, e.to];
      }
    }
  }

  return { x: bestX, z: bestZ, roadNodes: bestPair };
}

/**
 * Computes a shortest orthogonal path strictly along paved asphalt roads
 * between two coordinates on the HIPG road network.
 */
export function findRoadPath(from: Point2D, to: Point2D): Point2D[] {
  const g = buildRoadGraph();
  const s = snapToRoad(from);
  const t = snapToRoad(to);

  // If both points lie on the same straight road segment, return direct road segment
  if (
    (s.roadNodes[0] === t.roadNodes[0] && s.roadNodes[1] === t.roadNodes[1]) ||
    (s.roadNodes[0] === t.roadNodes[1] && s.roadNodes[1] === t.roadNodes[0])
  ) {
    return [
      [s.x, s.z],
      [t.x, t.z],
    ];
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>();

  for (const id of g.nodes.keys()) {
    dist.set(id, Infinity);
    prev.set(id, null);
    unvisited.add(id);
  }

  // Seed distances from start road segment endpoints
  for (const nId of s.roadNodes) {
    const n = g.nodes.get(nId)!;
    dist.set(nId, Math.hypot(n.x - s.x, n.z - s.z));
  }

  while (unvisited.size > 0) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id)!;
      if (d < best) {
        best = d;
        u = id;
      }
    }
    if (!u || best === Infinity) break;
    unvisited.delete(u);

    const nu = g.nodes.get(u)!;
    for (const edge of g.adj.get(u)!) {
      if (!unvisited.has(edge.to)) continue;
      const alt = best + edge.weight;
      if (alt < dist.get(edge.to)!) {
        dist.set(edge.to, alt);
        prev.set(edge.to, u);
      }
    }
    void nu;
  }

  // Pick best end node on target road segment
  let endId = t.roadNodes[0];
  let bestEndCost = Infinity;
  for (const nId of t.roadNodes) {
    const n = g.nodes.get(nId)!;
    const cost = (dist.get(nId) ?? Infinity) + Math.hypot(t.x - n.x, t.z - n.z);
    if (cost < bestEndCost) {
      bestEndCost = cost;
      endId = nId;
    }
  }

  const chain: Point2D[] = [];
  let cur: string | null = endId;
  while (cur) {
    const n = g.nodes.get(cur)!;
    chain.unshift([n.x, n.z]);
    cur = prev.get(cur) ?? null;
  }

  const full: Point2D[] = [[s.x, s.z], ...chain, [t.x, t.z]];

  // Deduplicate consecutive identical or collinear points
  const clean: Point2D[] = [];
  for (const pt of full) {
    const last = clean[clean.length - 1];
    if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.2) continue;
    clean.push([Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10]);
  }
  return clean;
}

/**
 * Resolves a yard container address (Block, Bay, Row, Tier) into exact 3D world coordinates
 * and the corresponding paved road access point beside that Bay.
 */
export function resolveContainerSlotPosition(
  blockId: string,
  bay: number,
  row: number,
  tier: number,
): YardSlotPosition {
  const block = hipgBlockById(blockId);
  const bx = block?.provisionalPosition.x ?? 28;
  const bz = block?.provisionalPosition.z ?? 64;
  const bw = block?.provisionalPosition.approxWidth ?? 56;
  const bd = block?.provisionalPosition.approxDepth ?? 11.2;

  const numBays = Math.max(2, Math.min(45, Math.floor((bw - 0.8) / BAY_PITCH)));
  const numRows = Math.max(1, Math.floor((bd - 1.4) / ROW_PITCH));
  const clampedBay = Math.max(1, Math.min(numBays, bay));
  const clampedRow = Math.max(1, Math.min(numRows, row));
  const clampedTier = Math.max(1, Math.min(4, tier));

  const x = bx - ((numBays - 1) * BAY_PITCH) / 2 + (clampedBay - 1) * BAY_PITCH;
  const z = bz - ((numRows - 1) * ROW_PITCH) / 2 + (clampedRow - 1) * ROW_PITCH;
  const y = CONTAINER_H / 2 + (clampedTier - 1) * CONTAINER_H;

  // Choose the nearest adjacent paved horizontal road
  const roadZs = [16, 62, 116, 162, 242];
  let bestRoadZ = 52;
  let bestDist = Infinity;
  for (const rz of roadZs) {
    const d = Math.abs(bz - rz);
    if (d < bestDist) {
      bestDist = d;
      bestRoadZ = rz;
    }
  }

  // For eastern spine blocks (H01, H02, L01, M01) at x = 97, H02/L01 are also reachable via eastSpine (x=64) or eastQuay (x=130)
  return {
    blockId,
    bay: clampedBay,
    row: clampedRow,
    tier: clampedTier,
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    accessPoint: [Math.round(x * 10) / 10, bestRoadZ],
  };
}
