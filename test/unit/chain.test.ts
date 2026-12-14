import { describe, it, expect, vi } from "vitest";
import { LiquidSDK } from "../../src/client";
import {
  ADDRESSES,
  ADDRESSES_ROBINHOOD,
  EXTERNAL,
  EXTERNAL_ROBINHOOD,
  ROBINHOOD_CHAIN_ID,
  getChainConfig,
} from "../../src/constants";

const ACCOUNT = "0x1234567890abcdef1234567890abcdef12345678" as const;

function sdkWith(chainId?: 8453 | 4663) {
  const writeContract = vi.fn().mockResolvedValue("0xdeadbeef" as const);
  const publicClient = {
    readContract: vi.fn(),
    waitForTransactionReceipt: vi
      .fn()
      .mockResolvedValue({ logs: [{ data: "0x", topics: [] }] }),
  };
  const walletClient = { writeContract, account: { address: ACCOUNT } };
  return { sdk: new LiquidSDK({ publicClient, walletClient, chainId }), writeContract };
}

async function deployArgs(chainId?: 8453 | 4663) {
  const { sdk, writeContract } = sdkWith(chainId);
  try {
    await sdk.deployToken({ name: "T", symbol: "T" });
  } catch {
    // expected: mock receipt has no TokenCreated event
  }
  return writeContract.mock.calls[0][0];
}

describe("chain selection", () => {
  it("defaults to Base", () => {
    const { sdk } = sdkWith();
    expect(sdk.chainId).toBe(8453);
    expect(sdk.addresses).toBe(ADDRESSES);
    expect(sdk.external).toBe(EXTERNAL);
  });

  it("resolves Robinhood Chain addresses", () => {
    const { sdk } = sdkWith(ROBINHOOD_CHAIN_ID);
    expect(sdk.chainId).toBe(4663);
    expect(sdk.addresses).toBe(ADDRESSES_ROBINHOOD);
    expect(sdk.external).toBe(EXTERNAL_ROBINHOOD);
  });

  it("throws on an unsupported chain", () => {
    expect(() => getChainConfig(1)).toThrow(/Unsupported chainId/);
    expect(
      () => new LiquidSDK({ publicClient: {}, chainId: 1 as unknown as 8453 }),
    ).toThrow(/Unsupported chainId/);
  });

  it("rejects a client on a different chain", () => {
    expect(
      () =>
        new LiquidSDK({
          publicClient: { chain: { id: 8453 } },
          chainId: ROBINHOOD_CHAIN_ID,
        }),
    ).toThrow(/does not match/);
  });

  it("deploys on Robinhood Chain with that chain's factory and defaults", async () => {
    const call = await deployArgs(ROBINHOOD_CHAIN_ID);
    expect(call.address).toBe(ADDRESSES_ROBINHOOD.FACTORY);
    expect(call.chain.id).toBe(4663);
    const cfg = call.args[0];
    expect(cfg.tokenConfig.originatingChainId).toBe(4663n);
    expect(cfg.poolConfig.hook).toBe(ADDRESSES_ROBINHOOD.HOOK_DYNAMIC_FEE_V2);
    expect(cfg.poolConfig.pairedToken).toBe(EXTERNAL_ROBINHOOD.WETH);
    expect(cfg.lockerConfig.locker).toBe(ADDRESSES_ROBINHOOD.LP_LOCKER_FEE_CONVERSION);
    expect(cfg.mevModuleConfig.mevModule).toBe(ADDRESSES_ROBINHOOD.MEV_DESCENDING_FEES);
  });

  it("keeps Base deploys on Base", async () => {
    const call = await deployArgs();
    expect(call.address).toBe(ADDRESSES.FACTORY);
    expect(call.chain.id).toBe(8453);
    expect(call.args[0].tokenConfig.originatingChainId).toBe(8453n);
  });
});
