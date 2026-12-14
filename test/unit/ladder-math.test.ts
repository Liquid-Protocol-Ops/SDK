import { describe, it, expect } from "vitest";
import { tickForMc, mcForTick, snapTick } from "../../src/ladder";

const SUPPLY = 100_000_000_000n * 10n ** 18n; // 100B, 18 dec

describe("ladder math", () => {
  it("snapTick rounds to the nearest multiple", () => {
    expect(snapTick(-198701, 60)).toBe(-198720);
    expect(snapTick(101, 60)).toBe(120);
    expect(snapTick(0, 60)).toBe(0);
  });

  it("mcForTick(tickForMc(mc)) round-trips within snapping tolerance", () => {
    const mc = 800_000; // ~$0.8M, WETH ~$3500
    const tick = snapTick(tickForMc(mc, 3500, SUPPLY, 18, 18), 60);
    const back = mcForTick(tick, 3500, SUPPLY, 18, 18);
    expect(back).toBeGreaterThan(mc * 0.98);
    expect(back).toBeLessThan(mc * 1.02);
  });

  it("higher target MC => higher (less negative) tick", () => {
    const lo = tickForMc(30_000, 3500, SUPPLY, 18, 18);
    const hi = tickForMc(1_000_000_000, 3500, SUPPLY, 18, 18);
    expect(hi).toBeGreaterThan(lo);
  });
});
