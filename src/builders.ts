import { type Address, type Hex, encodeAbiParameters, zeroAddress } from "viem";
import type { PoolDynamicConfigVars } from "./types";
import { DEFAULTS, TOKEN } from "./constants";
import { FeePreference } from "./utils/encoding";

// ── Config encoders for deployToken ──────────────────────────────────
//
// The default hook / locker / MEV module each require an ABI-encoded config
// blob (`poolData` / `lockerData` / `mevModuleData`). These helpers build them
// to match the on-chain struct layouts exactly; validated against `cast
// abi-encode` in builders.test.ts.

/**
 * LP-locker fee-conversion preference. Same enum as `FeePreference`
 * (Both = 0, Paired = 1, Liquid = 2), exported under its on-chain name.
 */
export const FeeIn = FeePreference;
export type FeeIn = FeePreference;

/** Descending-fee MEV module config. Matches `ILiquidMevDescendingFees.FeeConfig`. */
export interface DescendingMevFeeConfig {
  /** Starting LP fee in pips (1e6 = 100%). Must be > 0 and <= MAX_MEV_LP_FEE. */
  startingFee: number;
  /** Ending LP fee in pips. */
  endingFee: number;
  /** Seconds over which the fee decays. Must be > 0 and <= MAX_MEV_MODULE_DELAY (120s). */
  secondsToDecay: bigint;
}

const POOL_DYNAMIC_VARS_TUPLE = {
  type: "tuple",
  components: [
    { name: "baseFee", type: "uint24" },
    { name: "maxLpFee", type: "uint24" },
    { name: "referenceTickFilterPeriod", type: "uint256" },
    { name: "resetPeriod", type: "uint256" },
    { name: "resetTickFilter", type: "int24" },
    { name: "feeControlNumerator", type: "uint256" },
    { name: "decayFilterBps", type: "uint24" },
  ],
} as const;

const POOL_INIT_DATA_TUPLE = {
  type: "tuple",
  components: [
    { name: "extension", type: "address" },
    { name: "extensionData", type: "bytes" },
    { name: "feeData", type: "bytes" },
  ],
} as const;

const LP_FEE_CONVERSION_TUPLE = {
  type: "tuple",
  components: [{ name: "feePreference", type: "uint8[]" }],
} as const;

const DESCENDING_FEE_CONFIG_TUPLE = {
  type: "tuple",
  components: [
    { name: "startingFee", type: "uint24" },
    { name: "endingFee", type: "uint24" },
    { name: "secondsToDecay", type: "uint256" },
  ],
} as const;

/** Encode `PoolDynamicConfigVars` into the hook's inner `feeData` bytes. */
export function encodePoolDynamicConfigVars(vars: PoolDynamicConfigVars): Hex {
  return encodeAbiParameters([POOL_DYNAMIC_VARS_TUPLE], [vars]);
}

/**
 * Build `poolData` for the dynamic-fee hook: `PoolInitializationData{ extension,
 * extensionData, feeData }` where `feeData = encode(PoolDynamicConfigVars)`.
 */
export function buildDynamicFeePoolData(
  feeVars: PoolDynamicConfigVars,
  extension: Address = zeroAddress,
  extensionData: Hex = "0x",
): Hex {
  return encodeAbiParameters(
    [POOL_INIT_DATA_TUPLE],
    [{ extension, extensionData, feeData: encodePoolDynamicConfigVars(feeVars) }],
  );
}

/**
 * Build `lockerData` for `LiquidLpLockerFeeConversion`. Pass one `FeeIn` per
 * reward recipient (length must match `rewardRecipients`).
 */
export function buildFeeConversionLockerData(feePreference: FeeIn[]): Hex {
  return encodeAbiParameters([LP_FEE_CONVERSION_TUPLE], [{ feePreference }]);
}

/** Build `mevModuleData` for `LiquidMevDescendingFees`. */
export function buildDescendingMevData(config: DescendingMevFeeConfig): Hex {
  return encodeAbiParameters([DESCENDING_FEE_CONFIG_TUPLE], [config]);
}

// ── Sensible defaults (used by deployToken when the caller omits config) ─────

/**
 * Default dynamic-fee config, matching the Liquid app's live Base launches
 * (Dec 2026): 1% base fee, rising toward a 5% cap with volatility.
 */
export const DEFAULT_DYNAMIC_FEE_VARS: PoolDynamicConfigVars = {
  baseFee: 10_000,
  maxLpFee: 50_000,
  referenceTickFilterPeriod: 300n,
  resetPeriod: 3600n,
  resetTickFilter: 100,
  feeControlNumerator: 100n,
  decayFilterBps: 5_000,
};

/** Default MEV schedule: 50% → 1% over 120s (the max anti-sniper window). */
export const DEFAULT_DESCENDING_MEV: DescendingMevFeeConfig = {
  startingFee: DEFAULTS.DESCENDING_STARTING_FEE,
  endingFee: DEFAULTS.DESCENDING_ENDING_FEE,
  secondsToDecay: BigInt(DEFAULTS.DESCENDING_SECONDS_TO_DECAY),
};

/**
 * Compute `tickIfToken0IsLiquid` for a target market cap, assuming the launched
 * token is `currency0` (sorts below the paired token) and single-sided liquidity.
 *
 * `MC_usd = 1.0001^tick × supply × pairedTokenUsd` ⇒
 * `tick = ln(MC / (supply × pairedUsd)) / ln(1.0001)`, snapped to `tickSpacing`.
 *
 * Use this helper to size the start tick to your paired token's USD price and
 * target cap (required for non-WETH pairs, which have no safe default tick).
 */
export function tickForTargetMarketCap(params: {
  marketCapUsd: number;
  pairedTokenUsd: number;
  supply?: bigint;
  tickSpacing?: number;
}): number {
  const supplyTokens = Number(params.supply ?? TOKEN.SUPPLY) / 1e18;
  const price = params.marketCapUsd / (supplyTokens * params.pairedTokenUsd);
  const rawTick = Math.log(price) / Math.log(1.0001);
  const spacing = params.tickSpacing ?? DEFAULTS.TICK_SPACING;
  return Math.round(rawTick / spacing) * spacing;
}
