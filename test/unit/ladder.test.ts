import { describe, it, expect } from "vitest";
import { buildLadder, type LadderProfile } from "../../src/ladder";

const base = { pairedTokenUsd: 3500, startMcUsd: 30_000, topMcUsd: 1_000_000_000 };
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const snapped = (t: number, s = 60) => t % s === 0;

describe("buildLadder validity (all locker rules)", () => {
  const profiles: LadderProfile[] = ["legacy", "frontLoaded", "bell", "barbell", "flat"];
  for (const profile of profiles) {
    for (const positions of profile === "legacy" ? [1] : [2, 3, 5, 7]) {
      for (const aggressiveness of [0, 0.5, 1]) {
        it(`${profile} n=${positions} a=${aggressiveness} is locker-valid`, () => {
          const r = buildLadder({ ...base, profile, positions, aggressiveness });
          const n = r.positionBps.length;
          expect(n).toBeLessThanOrEqual(7);
          expect(n).toBe(profile === "legacy" ? 1 : positions);
          expect(r.tickLower.length).toBe(n);
          expect(r.tickUpper.length).toBe(n);
          expect(sum(r.positionBps)).toBe(10000);
          for (let i = 0; i < n; i++) {
            expect(r.positionBps[i]).toBeGreaterThan(0);
            expect(snapped(r.tickLower[i])).toBe(true);
            expect(snapped(r.tickUpper[i])).toBe(true);
            expect(r.tickLower[i]).toBeLessThan(r.tickUpper[i]);
            expect(r.tickLower[i]).toBeGreaterThanOrEqual(r.tickIfToken0IsLiquid);
            expect(r.tickLower[i]).toBeGreaterThanOrEqual(-887272);
            expect(r.tickUpper[i]).toBeLessThanOrEqual(887220);
          }
          expect(r.summary.length).toBe(n);
        });
      }
    }
  }

  it("legacy is one full-range position", () => {
    const r = buildLadder({ ...base, profile: "legacy", positions: 1 });
    expect(r.positionBps).toEqual([10000]);
    expect(r.tickLower).toEqual([r.tickIfToken0IsLiquid]);
    expect(r.tickUpper).toEqual([887220]);
  });

  it("throws when topMc <= startMc", () => {
    expect(() => buildLadder({ ...base, profile: "flat", positions: 3, topMcUsd: 20_000 }))
      .toThrow();
  });

  it("throws when positions > 7", () => {
    expect(() => buildLadder({ ...base, profile: "flat", positions: 8 })).toThrow();
  });

  it("throws when the MC range is too tight for N positions", () => {
    expect(() => buildLadder({ ...base, profile: "flat", positions: 7, topMcUsd: base.startMcUsd * 1.001 })).toThrow();
  });

  it("throws on non-integer positions", () => {
    expect(() => buildLadder({ ...base, profile: "flat", positions: 3.5 })).toThrow();
  });

  it("summary: last position is the tail (mcHigh Infinity), earlier are finite bands", () => {
    const r = buildLadder({ ...base, profile: "frontLoaded", positions: 5 });
    expect(r.summary[4].tail).toBe(true);
    expect(r.summary[4].mcHighUsd).toBe(Infinity);
    for (let i = 0; i < 4; i++) {
      expect(r.summary[i].tail).toBe(false);
      expect(Number.isFinite(r.summary[i].mcHighUsd)).toBe(true);
      expect(r.summary[i].mcLowUsd).toBeLessThan(r.summary[i].mcHighUsd);
    }
    expect(r.summary[0].mcLowUsd).toBeGreaterThan(base.startMcUsd * 0.8);
    expect(r.summary[0].mcLowUsd).toBeLessThan(base.startMcUsd * 1.25);
    expect(r.tickSpacing).toBe(60);
  });

  it("legacy single position is a tail to max", () => {
    const r = buildLadder({ ...base, profile: "legacy", positions: 1 });
    expect(r.summary[0].tail).toBe(true);
    expect(r.summary[0].mcHighUsd).toBe(Infinity);
  });
});

describe("buildLadder validity across MC-range variations", () => {
  const ranges = [
    { startMcUsd: 30_000, topMcUsd: 1_000_000_000 },
    { startMcUsd: 100_000, topMcUsd: 5_000_000 },
  ];
  const profiles: LadderProfile[] = ["legacy", "frontLoaded", "bell", "barbell", "flat"];
  for (const range of ranges) {
    for (const profile of profiles) {
      for (const positions of profile === "legacy" ? [1] : [2, 3, 5, 7]) {
        it(`range[${range.startMcUsd}-${range.topMcUsd}] ${profile} n=${positions} is locker-valid`, () => {
          const r = buildLadder({ pairedTokenUsd: 3500, ...range, profile, positions });
          const n = r.positionBps.length;
          expect(n).toBeLessThanOrEqual(7);
          expect(sum(r.positionBps)).toBe(10000);
          for (let i = 0; i < n; i++) {
            expect(r.positionBps[i]).toBeGreaterThan(0);
            expect(snapped(r.tickLower[i])).toBe(true);
            expect(snapped(r.tickUpper[i])).toBe(true);
            expect(r.tickLower[i]).toBeLessThan(r.tickUpper[i]);
            expect(r.tickLower[i]).toBeGreaterThanOrEqual(r.tickIfToken0IsLiquid);
            expect(r.tickLower[i]).toBeGreaterThanOrEqual(-887272);
            expect(r.tickUpper[i]).toBeLessThanOrEqual(887220);
          }
          expect(r.summary.length).toBe(n);
        });
      }
    }
  }
});
