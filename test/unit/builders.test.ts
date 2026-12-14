import { describe, it, expect } from "vitest";
import { decodeAbiParameters, zeroAddress } from "viem";
import {
  FeeIn,
  encodePoolDynamicConfigVars,
  buildDynamicFeePoolData,
  buildFeeConversionLockerData,
  buildDescendingMevData,
  DEFAULT_DYNAMIC_FEE_VARS,
  DEFAULT_DESCENDING_MEV,
  tickForTargetMarketCap,
} from "../../src/builders";

// Expected values are `cast abi-encode` output for the matching Solidity structs
// (validated against the on-chain layouts used to deploy on Robinhood Chain).

describe("config encoders match cast abi-encode", () => {
  it("buildDescendingMevData -> FeeConfig(uint24,uint24,uint256)", () => {
    expect(
      buildDescendingMevData({
        startingFee: 500_000,
        endingFee: 10_000,
        secondsToDecay: 120n,
      })
    ).toBe(
      "0x000000000000000000000000000000000000000000000000000000000007a12000000000000000000000000000000000000000000000000000000000000027100000000000000000000000000000000000000000000000000000000000000078"
    );
  });

  it("buildFeeConversionLockerData([Paired]) -> LpFeeConversionInfo(uint8[])", () => {
    expect(buildFeeConversionLockerData([FeeIn.Paired])).toBe(
      "0x0000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000001"
    );
  });

  it("encodePoolDynamicConfigVars(DEFAULT) -> feeData matching the Liquid app's live launches", () => {
    expect(encodePoolDynamicConfigVars(DEFAULT_DYNAMIC_FEE_VARS)).toBe(
      "0x0000000000000000000000000000000000000000000000000000000000002710000000000000000000000000000000000000000000000000000000000000c350000000000000000000000000000000000000000000000000000000000000012c0000000000000000000000000000000000000000000000000000000000000e10000000000000000000000000000000000000000000000000000000000000006400000000000000000000000000000000000000000000000000000000000000640000000000000000000000000000000000000000000000000000000000001388"
    );
  });

  it("buildDynamicFeePoolData round-trips through decode", () => {
    const feeData = encodePoolDynamicConfigVars(DEFAULT_DYNAMIC_FEE_VARS);
    const poolData = buildDynamicFeePoolData(DEFAULT_DYNAMIC_FEE_VARS);
    const [decoded] = decodeAbiParameters(
      [
        {
          type: "tuple",
          components: [
            { name: "extension", type: "address" },
            { name: "extensionData", type: "bytes" },
            { name: "feeData", type: "bytes" },
          ],
        },
      ],
      poolData
    ) as [{ extension: string; extensionData: string; feeData: string }];
    expect(decoded.extension.toLowerCase()).toBe(zeroAddress);
    expect(decoded.extensionData).toBe("0x");
    expect(decoded.feeData).toBe(feeData);
  });

  it("lockerData length matches recipient count", () => {
    const three = buildFeeConversionLockerData([
      FeeIn.Paired,
      FeeIn.Both,
      FeeIn.Paired,
    ]);
    const [decoded] = decodeAbiParameters(
      [{ type: "tuple", components: [{ name: "feePreference", type: "uint8[]" }] }],
      three
    ) as [{ feePreference: readonly number[] }];
    expect(decoded.feePreference).toEqual([1, 0, 1]);
  });
});

describe("defaults are non-empty (deployToken defaults must not be '0x')", () => {
  it("DEFAULT_DESCENDING_MEV encodes to a real FeeConfig", () => {
    expect(buildDescendingMevData(DEFAULT_DESCENDING_MEV).length).toBeGreaterThan(2);
    expect(DEFAULT_DESCENDING_MEV.startingFee).toBeGreaterThan(0);
    expect(DEFAULT_DESCENDING_MEV.secondsToDecay).toBeGreaterThan(0n);
  });
});

describe("tickForTargetMarketCap", () => {
  it("lower target MC => more-negative tick, snapped to spacing", () => {
    const low = tickForTargetMarketCap({ marketCapUsd: 20_000, pairedTokenUsd: 3500 });
    const high = tickForTargetMarketCap({ marketCapUsd: 2_000_000, pairedTokenUsd: 3500 });
    expect(low).toBeLessThan(high);
    expect(Math.abs(low % 200)).toBe(0); // default spacing = DEFAULTS.TICK_SPACING
    expect(Math.abs(high % 200)).toBe(0);
  });
});
