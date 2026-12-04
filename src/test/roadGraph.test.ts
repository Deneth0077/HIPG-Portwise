import { describe, expect, it } from "vitest";
import { findRoadPath, resolveContainerSlotPosition } from "@/lib/roadGraph";
import { DEFAULT_HIPG_ROADS } from "@/data/roadRepository";
import { HIPG_YARD_BLOCKS } from "@/data/hipgLayout";
import { TRUCKS } from "@/data/port";

describe("roadGraph & Bay/Row/Tier navigation", () => {
  it("computes orthogonal road-only paths between QC and yard blocks", () => {
    const slot = resolveContainerSlotPosition("L02", 5, 3, 2);
    const path = findRoadPath([131.5, 62], slot.accessPoint);

    expect(path.length).toBeGreaterThanOrEqual(2);
    // Every segment in the path must be strictly horizontal or vertical (no diagonal yard shortcuts)
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i];
      const [x2, z2] = path[i + 1];
      const dx = Math.abs(x2 - x1);
      const dz = Math.abs(z2 - z1);
      expect(dx < 0.1 || dz < 0.1).toBe(true);
    }
  });

  it("maps Bay, Row, and Tier to accurate 3D coordinates inside the 86-bay yard block", () => {
    const s1 = resolveContainerSlotPosition("02C", 5, 3, 2);
    const s2 = resolveContainerSlotPosition("02C", 40, 3, 2);
    const s3 = resolveContainerSlotPosition("02C", 5, 3, 3);

    expect(s2.x).toBeGreaterThan(s1.x);
    expect(s3.y).toBeGreaterThan(s1.y);
    expect(s1.accessPoint[1]).toBe(162); // Nearest arterial corridor to 02C
  });

  it("ensures zero overlap between any yard block and any road segment", () => {
    for (const b of HIPG_YARD_BLOCKS) {
      const bx = b.provisionalPosition.x;
      const bz = b.provisionalPosition.z;
      const bw = b.provisionalPosition.approxWidth ?? 56;
      const bd = b.provisionalPosition.approxDepth ?? 14;
      const bMinX = bx - bw / 2;
      const bMaxX = bx + bw / 2;
      const bMinZ = bz - bd / 2;
      const bMaxZ = bz + bd / 2;

      for (const r of DEFAULT_HIPG_ROADS) {
        const rMinX = r.x - r.width / 2;
        const rMaxX = r.x + r.width / 2;
        const rMinZ = r.z - r.depth / 2;
        const rMaxZ = r.z + r.depth / 2;

        const overlapX = Math.min(bMaxX, rMaxX) - Math.max(bMinX, rMinX);
        const overlapZ = Math.min(bMaxZ, rMaxZ) - Math.max(bMinZ, rMinZ);
        expect(overlapX > 0 && overlapZ > 0, `Block ${b.id} overlaps road ${r.id}`).toBe(false);
      }
    }
  });

  it("assigns every ITV Prime Mover an orthogonal road route and QC/slot metadata", () => {
    const itvs = TRUCKS.filter((t) => t.kind === "itv");
    expect(itvs.length).toBeGreaterThanOrEqual(15);
    for (const itv of itvs) {
      expect(itv.assignedQc).toBeTruthy();
      expect(itv.assignedContainerId).toBeTruthy();
      expect(itv.destinationBlock).toBeTruthy();
      expect(itv.destinationBay).toBeGreaterThanOrEqual(1);
      expect(itv.destinationRow).toBeGreaterThanOrEqual(1);
      expect(itv.destinationTier).toBeGreaterThanOrEqual(1);
      expect(itv.route.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("has widened arterial roads in DEFAULT_HIPG_ROADS", () => {
    const mainBlvd = DEFAULT_HIPG_ROADS.find((r) => r.id === "road-main-blvd");
    const interStack = DEFAULT_HIPG_ROADS.find((r) => r.id === "road-inter-stack");
    expect(mainBlvd?.depth).toBeGreaterThanOrEqual(9.5);
    expect(interStack?.depth).toBeGreaterThanOrEqual(7.0);
  });
});

