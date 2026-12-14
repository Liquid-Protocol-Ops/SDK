import { describe, it, expect, vi } from "vitest";
import { LiquidSDK } from "../../src/client";

const ACCOUNT = "0x1234567890abcdef1234567890abcdef12345678" as const;
const WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73" as const;

function sdk() {
  return new LiquidSDK({
    chainId: 4663,
    publicClient: { readContract: vi.fn() },
    walletClient: { writeContract: vi.fn(), account: { address: ACCOUNT } },
  } as any);
}

describe("launchWithLadder", () => {
  it("dry-run computes a valid ladder + salt, does NOT broadcast", async () => {
    const s = sdk();
    const wc = (s as any).walletClient.writeContract;
    const out = await s.launchWithLadder({
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "frontLoaded", startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 5, pairedTokenUsd: 3500 },
      dryRun: true,
    });
    expect(wc).not.toHaveBeenCalled();
    expect(out.ladder.positionBps.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(out.deployParams.tickLower).toEqual(out.ladder.tickLower);
    expect(out.deployParams.tickIfToken0IsLiquid).toBe(out.ladder.tickIfToken0IsLiquid);
    expect(out.predictedToken.toLowerCase() < WETH.toLowerCase()).toBe(true);
    expect(out.deployParams.salt).toBe(out.salt);
  });

  it("throws for multiple recipients without rewardBps", async () => {
    const s = sdk();
    await expect(s.launchWithLadder({
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "flat", startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 3, pairedTokenUsd: 3500 },
      rewardRecipients: ["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"],
      dryRun: true,
    })).rejects.toThrow();
  });
  it("multi-recipient with rewardBps produces matching-length reward arrays", async () => {
    const s = sdk();
    const out = await s.launchWithLadder({
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "flat", startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 3, pairedTokenUsd: 3500 },
      rewardRecipients: ["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"],
      rewardBps: [6000, 4000],
      dryRun: true,
    });
    expect(out.deployParams.rewardBps).toEqual([6000, 4000]);
    expect(out.deployParams.rewardAdmins?.length).toBe(2);
    expect(out.deployParams.rewardRecipients?.length).toBe(2);
  });

  it("threads tickSpacing from the ladder into deployParams", async () => {
    const s = sdk();
    const out = await s.launchWithLadder({
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "flat", startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 3, pairedTokenUsd: 3500, tickSpacing: 200 },
      dryRun: true,
    });
    expect(out.deployParams.tickSpacing).toBe(200);
  });

  it("throws when rewardBps do not sum to 10000", async () => {
    const s = sdk();
    await expect(s.launchWithLadder({
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "flat", startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 3, pairedTokenUsd: 3500 },
      rewardRecipients: ["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"],
      rewardBps: [6000, 3000], dryRun: true,
    })).rejects.toThrow();
  });

  it("uses tokenAdmin as salt-mining admin + deployParams.tokenAdmin, defaulting rewards to the owner", async () => {
    const s = sdk();
    const SAFE = "0xF0E1D993E7ec19a1E83e6288bBE531A2C5ce4131" as const;
    const base = {
      name: "mytoken", symbol: "MTK", pairedToken: WETH,
      ladder: { profile: "flat" as const, startMcUsd: 30_000, topMcUsd: 1_000_000_000, positions: 3, pairedTokenUsd: 3500 },
      dryRun: true,
    };
    const withSafe = await s.launchWithLadder({ ...base, tokenAdmin: SAFE });
    const withDefault = await s.launchWithLadder(base);
    expect(withSafe.deployParams.tokenAdmin).toBe(SAFE);
    expect(withDefault.deployParams.tokenAdmin).toBe(ACCOUNT);
    // salt is mined with the admin, so a different admin yields a different address
    expect(withSafe.predictedToken).not.toBe(withDefault.predictedToken);
    // reward recipient + admin default to the owner
    expect(withSafe.deployParams.rewardRecipients).toEqual([SAFE]);
    expect(withSafe.deployParams.rewardAdmins).toEqual([SAFE]);
    // and the mined token still sorts below the paired token
    expect(withSafe.predictedToken.toLowerCase() < WETH.toLowerCase()).toBe(true);
  });
});
