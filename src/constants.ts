import { type Address, type Chain, defineChain, zeroAddress } from "viem";
import { base } from "viem/chains";

// ── Production addresses (Base mainnet) ──────────────────────────────

export const ADDRESSES = {
  FACTORY: "0x04F1a284168743759BE6554f607a10CEBdB77760" as Address,
  POOL_EXTENSION_ALLOWLIST:
    "0xb614167d79aDBaA9BA35d05fE1d5542d7316Ccaa" as Address,
  FEE_LOCKER: "0xF7d3BE3FC0de76fA5550C29A8F6fa53667B876FF" as Address,
  LP_LOCKER_FEE_CONVERSION:
    "0x77247fCD1d5e34A3703AcA898A591Dc7422435f3" as Address,
  VAULT: "0xdFCCC93257c20519A9005A2281CFBdF84836d50E" as Address,
  HOOK_DYNAMIC_FEE_V2:
    "0x80E2F7dC8C2C880BbC4BDF80A5Fb0eB8B1DB68CC" as Address,
  HOOK_STATIC_FEE_V2:
    "0x9811f10Cd549c754Fa9E5785989c422A762c28cc" as Address,
  SNIPER_AUCTION_V2:
    "0x187e8627c02c58F31831953C1268e157d3BfCefd" as Address,
  SNIPER_UTIL_V2: "0x2B6cd5Be183c388Dd0074d53c52317df1414cd9f" as Address,
  MEV_DESCENDING_FEES:
    "0x8D6B080e48756A99F3893491D556B5d6907b6910" as Address,
  AIRDROP_V2: "0x1423974d48f525462f1c087cBFdCC20BDBc33CdD" as Address,
  UNIV4_ETH_DEV_BUY:
    "0x5934097864dC487D21A7B4e4EEe201A39ceF728D" as Address,
  UNIV3_ETH_DEV_BUY:
    "0x376028cfb6b9A120E24Aa14c3FAc4205179c0025" as Address,
  PRESALE_ETH_TO_CREATOR:
    "0x3bca63EcB49d5f917092d10fA879Fdb422740163" as Address,
  PRESALE_ALLOWLIST:
    "0xCBb4ccC4B94E23233c14759f4F9629F7dD01f10B" as Address,
} as const;

// ── External protocol addresses (Base mainnet) ──────────────────────

export const EXTERNAL = {
  POOL_MANAGER: "0x498581fF718922c3f8e6A244956aF099B2652b2b" as Address,
  WETH: "0x4200000000000000000000000000000000000006" as Address,
  /** DIEM — Liquid's intelligence-economy token. Also a pair token for
   *  agent-token launches (see `createLiquidPositionsUSD`). */
  DIEM: "0xF4d97F2da56e8c3098f3a8D538DB630A2606a024" as Address,
  UNIVERSAL_ROUTER:
    "0x6fF5693b99212Da76ad316178A184AB56D299b43" as Address,
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3" as Address,
} as const;

// ── Fee constants ────────────────────────────────────────────────────

export const FEE = {
  /** Fee denominator used by Uniswap v4 (1,000,000 = 100%) */
  DENOMINATOR: 1_000_000,
  /** Protocol fee numerator: 200,000 / 1,000,000 = 20% of LP fees */
  PROTOCOL_FEE_NUMERATOR: 200_000,
  /** Max LP fee: 10% (100,000 / 1,000,000) */
  MAX_LP_FEE: 100_000,
  /** Max MEV fee: 80% (800,000 / 1,000,000) */
  MAX_MEV_FEE: 800_000,
  /** BPS denominator for token supply splits */
  BPS: 10_000,
} as const;

// ── Token constants ──────────────────────────────────────────────────

export const TOKEN = {
  /** Total supply for every token: 100 billion with 18 decimals */
  SUPPLY: 100_000_000_000n * 10n ** 18n,
  DECIMALS: 18,
  MAX_EXTENSIONS: 10,
  MAX_EXTENSION_BPS: 9000,
} as const;

// ── Pool position presets ────────────────────────────────────────────

export interface PoolPosition {
  tickLower: number;
  tickUpper: number;
  positionBps: number;
}

/**
 * Pre-built position configurations.
 *
 * - **Standard**: Single position covering full range (~$20K → $1.5B).
 *   Default starting tick -230400 (≈10 ETH market cap).
 *
 * - **Liquid**: 3-tranche default for Liquid Protocol.
 *   Hardcoded for ≈10 ETH start at ~$2070/ETH.
 *   For dynamic market cap targets, use `createPositionsUSD()` instead.
 *
 * Note: positionBps must sum to 10,000 (100%).
 */
export const POOL_POSITIONS = {
  /** Single position, 100% of liquidity in one range */
  Standard: [
    {
      tickLower: -230400, // ~10 ETH / ~$20K
      tickUpper: -120000, // ~$1.5B
      positionBps: 10_000,
    },
  ] as PoolPosition[],

  /** 5-position layout with concentrated mid-range liquidity */
  Liquid: [
    {
      tickLower: -230400,
      tickUpper: -216000,
      positionBps: 1_000, // 10%
    },
    {
      tickLower: -216000,
      tickUpper: -155000,
      positionBps: 5_000, // 50%
    },
    {
      tickLower: -202000,
      tickUpper: -155000,
      positionBps: 1_500, // 15%
    },
    {
      tickLower: -155000,
      tickUpper: -120000,
      positionBps: 2_000, // 20%
    },
    {
      tickLower: -141000,
      tickUpper: -120000,
      positionBps: 500,   // 5%
    },
  ] as PoolPosition[],
} as const;

// ── Default deploy configuration ────────────────────────────────────

/**
 * Liquid protocol defaults (Base addresses; `LiquidSDK` swaps in the matching
 * addresses for whichever chain it was built for).
 *
 * - Hook: Dynamic fee V2, 1% base fee rising to 5% with volatility
 *   (see `DEFAULT_DYNAMIC_FEE_VARS`)
 * - MEV: Descending fees, 50% → 1% over 120 seconds
 *   (see `DEFAULT_DESCENDING_MEV`)
 * - Tick spacing: 200
 * - Starting tick: -230400 (≈10 ETH market cap)
 * - Positions: 5-position Liquid preset
 *
 * The static-fee hook and sniper auction are still deployed and enabled; pass
 * `hook` / `poolData` / `mevModule` / `mevModuleData` explicitly to use them
 * (`encodeStaticFeePoolData`, `encodeSniperAuctionData`).
 */
export const DEFAULTS = {
  HOOK: ADDRESSES.HOOK_DYNAMIC_FEE_V2,
  /** LP Locker with fee conversion (converts fees to WETH before distributing) */
  LOCKER: ADDRESSES.LP_LOCKER_FEE_CONVERSION,
  TICK_SPACING: 200,
  TICK_IF_TOKEN0_IS_LIQUID: -230400,
  /** MEV module: descending fees */
  MEV_MODULE: ADDRESSES.MEV_DESCENDING_FEES,
  /** Descending-fee starting fee: 50% (500,000 uniBps) */
  DESCENDING_STARTING_FEE: 500_000,
  /** Descending-fee ending fee: 1% (10,000 uniBps) */
  DESCENDING_ENDING_FEE: 10_000,
  /** Descending-fee decay period: 120 seconds (the module's maximum) */
  DESCENDING_SECONDS_TO_DECAY: 120,
  // ── Values for the static-fee hook / sniper auction, when chosen explicitly ──
  /** Static fee on buys (ETH → token): 1% (100 bps) */
  PAIRED_FEE_BPS: 100,
  /** Static fee on sells (token → ETH): 1% (100 bps) */
  LIQUID_FEE_BPS: 100,
  /** Sniper auction starting fee: 80% (800,000 uniBps) */
  SNIPER_STARTING_FEE: 800_000,
  /** Sniper auction ending fee: 40% (400,000 uniBps) */
  SNIPER_ENDING_FEE: 400_000,
  /** Sniper auction decay period: 20 seconds */
  SNIPER_SECONDS_TO_DECAY: 20,
} as const;

// ── Chain ────────────────────────────────────────────────────────────

export const DEFAULT_CHAIN: typeof base = base;
export const DEFAULT_CHAIN_ID = 8453;
export const DEFAULT_RPC_URL = "https://base.drpc.org";

// ── Robinhood Chain (4663) ───────────────────────────────────────────
//
// Robinhood Chain is a Uniswap-v4-only EVM chain (gas token ETH). Full Liquid
// launchpad deployed 2026-07-12/13.
//
// Its Universal Router is a FORKED build whose V4 swap-param structs carry an
// extra `minHopPriceX36` field before `hookData`. On-chain contracts that build
// V4 router swaps must encode that 6-field layout; `LP_LOCKER_FEE_CONVERSION`
// below is the 4663-specific locker build that does so. Do NOT reuse Base's
// locker on 4663, and any SDK-side V4 router swap must encode the extra field
// on this chain or it will revert.

export const ROBINHOOD_CHAIN_ID = 4663;

export const robinhoodChain: Chain = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.mainnet.chain.robinhood.com"] },
  },
  blockExplorers: {
    default: {
      name: "Blockscout",
      url: "https://robinhoodchain.blockscout.com",
    },
  },
});

/** Liquid protocol addresses on Robinhood Chain (4663). */
export const ADDRESSES_ROBINHOOD = {
  FACTORY: "0x65c40274A1a2178A5140F80fcd6Fe7eFB954e6C2" as Address,
  POOL_EXTENSION_ALLOWLIST:
    "0x35a8eC5ac73631F6Be54eD417B982152a5952f31" as Address,
  FEE_LOCKER: "0xBd81F5d3a761929e3e93D5d3Ab6aB83960B7dE62" as Address,
  // 4663-specific build, fixed for the forked Universal Router. The original
  // locker 0xfc696955e903ba08ac5c1f8dc2729d0cb465f287 is superseded: its
  // Paired fee-conversion swap reverts on 4663 (kept enabled only so tokens
  // launched against it before the fix can still collect via FeeIn.Both).
  LP_LOCKER_FEE_CONVERSION:
    "0x4AB39080B54121136fEfFf86857641F40dA6b964" as Address,
  VAULT: "0xAfB4eC12693AEb6D6bff5A69d03462893F592380" as Address,
  HOOK_DYNAMIC_FEE_V2:
    "0xDee7DcDCf599306D3c29e8dd0E6F4C9c4b6F68Cc" as Address,
  HOOK_STATIC_FEE_V2:
    "0x6DF2567312B4ACF7C1817be08F101E5e693a28cC" as Address,
  SNIPER_AUCTION_V2:
    "0x583EF5F916d646546191c8cDc0BBE7EBC57FFF20" as Address,
  SNIPER_UTIL_V2: "0xfFc72D9831B593B75023C3D74a41baD659ACFeFF" as Address,
  MEV_DESCENDING_FEES:
    "0xd86416EEdb067213dF7336662b3fa3B3a1a5E205" as Address,
  AIRDROP_V2: "0x702A24D567314Bac4e945B9515F40154f55ACE37" as Address,
  UNIV4_ETH_DEV_BUY:
    "0xddD1F6FA6484B84092e9439bFa4EF15bFd1492f6" as Address,
  /** No Uniswap v3 on Robinhood Chain (v4-only). Zero for shape parity with Base. */
  UNIV3_ETH_DEV_BUY: zeroAddress as Address,
  PRESALE_ETH_TO_CREATOR:
    "0xC68Cb2FA7c4EAc5c339d8265CFa56c6b813AB0dd" as Address,
  PRESALE_ALLOWLIST:
    "0x19f2Db24c16b169e288122704aAa053537958116" as Address,
} as const;

/** External protocol addresses on Robinhood Chain (4663). DIEM is not deployed there. */
export const EXTERNAL_ROBINHOOD = {
  POOL_MANAGER: "0x8366a39CC670B4001A1121B8F6A443A643e40951" as Address,
  WETH: "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73" as Address,
  UNIVERSAL_ROUTER:
    "0x8876789976dEcBfCbBbe364623C63652db8C0904" as Address,
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3" as Address,
} as const;

// ── Chain registry ───────────────────────────────────────────────────

export const SUPPORTED_CHAIN_IDS = [
  DEFAULT_CHAIN_ID,
  ROBINHOOD_CHAIN_ID,
] as const;
export type SupportedChainId = (typeof SUPPORTED_CHAIN_IDS)[number];

export interface ChainConfig {
  chain: Chain;
  addresses: typeof ADDRESSES | typeof ADDRESSES_ROBINHOOD;
  external: typeof EXTERNAL | typeof EXTERNAL_ROBINHOOD;
}

/**
 * Resolve the viem chain plus the Liquid and external (Uniswap v4) address
 * sets for a supported chain. Throws on an unsupported chainId.
 */
export function getChainConfig(chainId: number): ChainConfig {
  switch (chainId) {
    case DEFAULT_CHAIN_ID:
      return { chain: base, addresses: ADDRESSES, external: EXTERNAL };
    case ROBINHOOD_CHAIN_ID:
      return {
        chain: robinhoodChain,
        addresses: ADDRESSES_ROBINHOOD,
        external: EXTERNAL_ROBINHOOD,
      };
    default:
      throw new Error(
        `Unsupported chainId ${chainId}. Supported: ${SUPPORTED_CHAIN_IDS.join(", ")}`,
      );
  }
}
