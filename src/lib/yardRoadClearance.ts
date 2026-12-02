import type { RoadSegment } from "@/data/roadTypes";

const DEFAULT_MARGIN = 1.5;

interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function getAabb(x: number, z: number, width: number, depth: number, rotDeg = 0): Box2D {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const hw = (width * cos + depth * sin) / 2;
  const hd = (width * sin + depth * cos) / 2;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}

/**
 * Checks whether a yard block overlaps any road (with safety margin) and, if so,
 * shifts its (x, z) position along the shortest axis to sit cleanly beside the road.
 */
export function resolveYardRoadOverlap(
  pos: { x: number; z: number },
  dims: { width: number; length: number; rotation?: number },
  roads: RoadSegment[],
  margin = DEFAULT_MARGIN,
): { x: number; z: number; adjusted: boolean } {
  let x = pos.x;
  let z = pos.z;
  let adjusted = false;

  for (let pass = 0; pass < 5; pass++) {
    let movedInPass = false;
    const yardBox = getAabb(x, z, dims.width, dims.length, dims.rotation ?? 0);
    const yHalfW = (yardBox.maxX - yardBox.minX) / 2;
    const yHalfD = (yardBox.maxZ - yardBox.minZ) / 2;

    for (const r of roads) {
      const roadBox = getAabb(r.x, r.z, r.width, r.depth, r.rotation ?? 0);
      const rMinX = roadBox.minX - margin;
      const rMaxX = roadBox.maxX + margin;
      const rMinZ = roadBox.minZ - margin;
      const rMaxZ = roadBox.maxZ + margin;

      const overlapX = Math.min(yardBox.maxX, rMaxX) - Math.max(yardBox.minX, rMinX);
      const overlapZ = Math.min(yardBox.maxZ, rMaxZ) - Math.max(yardBox.minZ, rMinZ);

      if (overlapX > 0.05 && overlapZ > 0.05) {
        // Compute push distances in all 4 cardinal directions
        const pushLeft = rMinX - yHalfW - x;   // negative
        const pushRight = rMaxX + yHalfW - x;  // positive
        const pushUp = rMinZ - yHalfD - z;     // negative
        const pushDown = rMaxZ + yHalfD - z;   // positive

        const candidates = [
          { dx: pushLeft, dz: 0, dist: Math.abs(pushLeft) },
          { dx: pushRight, dz: 0, dist: Math.abs(pushRight) },
          { dx: 0, dz: pushUp, dist: Math.abs(pushUp) },
          { dx: 0, dz: pushDown, dist: Math.abs(pushDown) },
        ].sort((a, b) => a.dist - b.dist);

        const best = candidates[0];
        x = Math.round((x + best.dx) * 10) / 10;
        z = Math.round((z + best.dz) * 10) / 10;
        adjusted = true;
        movedInPass = true;
        break;
      }
    }

    if (!movedInPass) break;
  }

  return { x, z, adjusted };
}

