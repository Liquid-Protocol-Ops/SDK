import { TOKEN } from "./constants";

export const MIN_TICK = -887272;
export const MAX_TICK = 887272;
const LN_10001 = Math.log(1.0001);

export type LadderProfile =
  | "legacy" | "frontLoaded" | "bell" | "barbell" | "flat";

export interface LadderInput {
  profile: LadderProfile;
  startMcUsd: number;
  topMcUsd: number;
  positions: number;
  aggressiveness?: number; // 0..1
  pairedTokenUsd: number;
  tickSpacing?: number;
  supply?: bigint;
  tokenDecimals?: number;
  pairedDecimals?: number;
}

export interface LadderPositionSummary {
  mcLowUsd: number;
  mcHighUsd: number;
  bps: number;
  sharePct: number;
  tail: boolean;
}

export interface LadderResult {
  tickIfToken0IsLiquid: number;
  tickLower: number[];
  tickUpper: number[];
  positionBps: number[];
  summary: LadderPositionSummary[];
  tickSpacing: number;
}

/** Raw price (paired-per-token, in raw units) for a target market cap. */
function priceRawForMc(
  mcUsd: number, pairedTokenUsd: number, supply: bigint,
  tokenDecimals: number, pairedDecimals: number,
): number {
  const supplyTokens = Number(supply) / 10 ** tokenDecimals;
  const pricePairedPerToken = mcUsd / (supplyTokens * pairedTokenUsd);
  return pricePairedPerToken * 10 ** (pairedDecimals - tokenDecimals);
}

export function tickForMc(
  mcUsd: number, pairedTokenUsd: number, supply: bigint,
  tokenDecimals: number, pairedDecimals: number,
): number {
  return Math.log(
    priceRawForMc(mcUsd, pairedTokenUsd, supply, tokenDecimals, pairedDecimals),
  ) / LN_10001;
}

export function mcForTick(
  tick: number, pairedTokenUsd: number, supply: bigint,
  tokenDecimals: number, pairedDecimals: number,
): number {
  const priceRaw = Math.pow(1.0001, tick);
  const pricePairedPerToken = priceRaw / 10 ** (pairedDecimals - tokenDecimals);
  const supplyTokens = Number(supply) / 10 ** tokenDecimals;
  return supplyTokens * pricePairedPerToken * pairedTokenUsd;
}

export function snapTick(tick: number, spacing: number): number {
  return Math.round(tick / spacing) * spacing;
}

/** Normalize positive raw weights to integer bps summing to exactly 10000. */
function normalizeBps(raw: number[]): number[] {
  const total = raw.reduce((s, x) => s + x, 0);
  const bps = raw.map((x) => Math.max(1, Math.round((x / total) * 10000)));
  const drift = 10000 - bps.reduce((s, x) => s + x, 0);
  const maxIdx = bps.indexOf(Math.max(...bps));
  bps[maxIdx] += drift; // fold rounding remainder into the largest bucket
  return bps;
}

export function profileWeights(
  profile: LadderProfile, n: number, aggressiveness: number,
): number[] {
  if (profile === "legacy" || n === 1) return [10000];
  const a = Math.min(1, Math.max(0, aggressiveness));
  const mid = (n - 1) / 2;
  const raw = Array.from({ length: n }, (_, i) => {
    switch (profile) {
      case "flat":
        return 1;
      case "frontLoaded":
        return Math.pow(1 - 0.8 * a, i); // geometric decay, steeper with a
      case "bell": {
        const t = mid === 0 ? 1 : 1 - Math.abs(i - mid) / mid; // 1 at center
        return Math.pow(t, 1 + 3 * a) + 0.02;
      }
      case "barbell": {
        const t = mid === 0 ? 1 : Math.abs(i - mid) / mid; // 1 at edges
        return Math.pow(t, 1 + 3 * a) + 0.02;
      }
    }
  }) as number[];
  return normalizeBps(raw);
}

export function buildLadder(input: LadderInput): LadderResult {
  const spacing = input.tickSpacing ?? 60;
  const supply = input.supply ?? TOKEN.SUPPLY;
  const tokenDec = input.tokenDecimals ?? 18;
  const pairedDec = input.pairedDecimals ?? 18;
  const a = input.aggressiveness ?? 0.5;
  const n = input.profile === "legacy" ? 1 : input.positions;

  if (n < 1 || n > 7) throw new Error(`positions must be 1..7, got ${n}`);
  if (input.profile !== "legacy" && !Number.isInteger(input.positions))
    throw new Error(`positions must be an integer, got ${input.positions}`);
  if (input.topMcUsd <= input.startMcUsd)
    throw new Error("topMcUsd must be greater than startMcUsd");

  const usableMax = Math.floor(MAX_TICK / spacing) * spacing;
  const t = (mc: number) =>
    snapTick(tickForMc(mc, input.pairedTokenUsd, supply, tokenDec, pairedDec), spacing);
  let startTick = Math.max(Math.ceil(MIN_TICK / spacing) * spacing, t(input.startMcUsd));
  const topTick = Math.min(usableMax, t(input.topMcUsd));
  if (topTick <= startTick)
    throw new Error("tick range too small for the given MC range / spacing");
  if (n > 1 && topTick - startTick < n * spacing)
    throw new Error(`MC range too small for ${n} positions at tick spacing ${spacing}`);

  const positionBps = profileWeights(input.profile, n, a);

  // Band lowers stagger from startTick toward topTick; last band runs to the ceiling.
  const tickLower: number[] = [];
  const tickUpper: number[] = [];
  let prev = startTick - spacing;
  for (let i = 0; i < n; i++) {
    let lo = n === 1 ? startTick
      : snapTick(startTick + ((topTick - startTick) * i) / n, spacing);
    if (lo <= prev) lo = prev + spacing;   // keep strictly increasing
    prev = lo;
    tickLower.push(lo);
  }
  for (let i = 0; i < n; i++)
    tickUpper.push(i === n - 1 ? usableMax : tickLower[i + 1]);

  if (tickLower.length !== n || tickUpper.length !== n || positionBps.length !== n)
    throw new Error("position array length mismatch");

  // Validate every locker rule.
  for (let i = 0; i < n; i++) {
    if (tickLower[i] % spacing !== 0 || tickUpper[i] % spacing !== 0)
      throw new Error(`position ${i} tick not snapped to spacing`);
    if (tickLower[i] >= tickUpper[i])
      throw new Error(`position ${i} tickLower >= tickUpper (range too tight for ${n} positions)`);
    if (tickLower[i] < startTick)
      throw new Error(`position ${i} tickLower below start tick`);
    if (tickLower[i] < MIN_TICK || tickUpper[i] > usableMax)
      throw new Error(`position ${i} tick out of bounds`);
    if (positionBps[i] <= 0) throw new Error(`position ${i} has zero bps`);
  }
  if (positionBps.reduce((s, x) => s + x, 0) !== 10000)
    throw new Error("positionBps must sum to 10000");

  const summary: LadderPositionSummary[] = tickLower.map((lo, i) => {
    const tail = tickUpper[i] === usableMax;
    return {
      mcLowUsd: mcForTick(lo, input.pairedTokenUsd, supply, tokenDec, pairedDec),
      // A to-max band's true high is ~1e53 USD — not a meaningful number for an
      // operator report. Report Infinity for the tail instead of that nonsense.
      mcHighUsd: tail
        ? Infinity
        : mcForTick(tickUpper[i], input.pairedTokenUsd, supply, tokenDec, pairedDec),
      bps: positionBps[i],
      sharePct: positionBps[i] / 100,
      tail,
    };
  });

  return {
    tickIfToken0IsLiquid: startTick,
    tickLower,
    tickUpper,
    positionBps,
    summary,
    tickSpacing: spacing,
  };
}
