import { describe, it, expect } from "vitest";
import { profileWeights } from "../../src/ladder";

const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);

describe("profileWeights", () => {
  for (const profile of ["frontLoaded", "bell", "barbell", "flat"] as const) {
    for (const n of [2, 3, 5, 7]) {
      it(`${profile} n=${n}: sums to 10000, all > 0`, () => {
        const w = profileWeights(profile, n, 0.5);
        expect(w.length).toBe(n);
        expect(sum(w)).toBe(10000);
        expect(w.every((x) => x > 0)).toBe(true);
      });
    }
  }
  it("legacy => single 10000", () => {
    expect(profileWeights("legacy", 1, 0.5)).toEqual([10000]);
  });
  it("flat is (near) even", () => {
    const w = profileWeights("flat", 5, 0.5);
    expect(Math.max(...w) - Math.min(...w)).toBeLessThanOrEqual(1);
  });
  it("frontLoaded puts the most weight first", () => {
    const w = profileWeights("frontLoaded", 5, 0.8);
    expect(w[0]).toBe(Math.max(...w));
  });
  it("bell peaks in the middle", () => {
    const w = profileWeights("bell", 5, 0.8);
    expect(w[2]).toBe(Math.max(...w));
  });
});
