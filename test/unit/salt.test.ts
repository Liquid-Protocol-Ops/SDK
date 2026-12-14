import { describe, it, expect } from "vitest";
import { getAddress } from "viem";
import { predictTokenAddress, mineTokenSalt } from "../../src/salt";
import { pad, toHex } from "viem";

const FACTORY = "0x65c40274A1a2178A5140F80fcd6Fe7eFB954e6C2" as const;
const ADMIN = "0x4e68600Ba1F1D6C65B05b9287237D51a61F9A47A" as const;
const ELT = "0x06f25d40108E31e7F7787412180216c87bCfF7f0" as const;

describe("salt / CREATE2 prediction", () => {
  it("reproduces the deployed ELT token address (tokenConfig.salt = 26)", () => {
    const addr = predictTokenAddress({
      factory: FACTORY, admin: ADMIN,
      tokenConfigSalt: pad(toHex(26n), { size: 32 }),
      name: "ethlockertest", symbol: "ELT", chainId: 4663,
    });
    expect(getAddress(addr)).toBe(getAddress(ELT));
  });

  it("mineTokenSalt finds a token sorting below a high paired address", () => {
    const paired = "0xffffffffffffffffffffffffffffffffffffffff" as const;
    const { predictedToken } = mineTokenSalt({
      factory: FACTORY, admin: ADMIN,
      name: "mytoken", symbol: "MTK", chainId: 4663, pairedToken: paired,
    });
    expect(predictedToken.toLowerCase() < paired.toLowerCase()).toBe(true);
  });
});
