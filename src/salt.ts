import {
  type Address, type Hex,
  encodeAbiParameters, encodePacked, getContractAddress, keccak256, pad, toHex,
} from "viem";
import { TOKEN } from "./constants";
import { LIQUID_TOKEN_CREATION_CODE } from "./liquidTokenCreationCode";

export interface PredictTokenParams {
  factory: Address;
  admin: Address;
  tokenConfigSalt: Hex; // bytes32
  name: string;
  symbol: string;
  supply?: bigint;
  image?: string;
  metadata?: string;
  context?: string;
  chainId: number;
}

export interface MineSaltParams extends Omit<PredictTokenParams, "tokenConfigSalt"> {
  pairedToken: Address;
  maxIterations?: number;
}

/** Full init code = creationCode ++ abi.encode(ctor args). Constant across salts. */
function buildInitCode(p: Omit<PredictTokenParams, "tokenConfigSalt">): Hex {
  const args = encodeAbiParameters(
    [
      { type: "string" }, { type: "string" }, { type: "uint256" },
      { type: "address" }, { type: "string" }, { type: "string" },
      { type: "string" }, { type: "uint256" },
    ],
    [
      p.name, p.symbol, p.supply ?? TOKEN.SUPPLY, p.admin,
      p.image ?? "", p.metadata ?? "", p.context ?? "", BigInt(p.chainId),
    ],
  );
  return encodePacked(["bytes", "bytes"], [LIQUID_TOKEN_CREATION_CODE, args]);
}

/** Factory derives the CREATE2 salt as keccak256(abi.encode(admin, tokenConfig.salt)). */
function derivedSaltFor(admin: Address, tokenConfigSalt: Hex): Hex {
  return keccak256(
    encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [admin, tokenConfigSalt]),
  );
}

export function predictTokenAddress(p: PredictTokenParams): Address {
  return getContractAddress({
    opcode: "CREATE2",
    from: p.factory,
    salt: derivedSaltFor(p.admin, p.tokenConfigSalt),
    bytecode: buildInitCode(p),
  });
}

export function mineTokenSalt(
  p: MineSaltParams,
): { salt: Hex; predictedToken: Address } {
  const bytecode = buildInitCode(p); // ctor args are salt-independent
  const paired = p.pairedToken.toLowerCase();
  const max = p.maxIterations ?? 5_000_000;
  for (let i = 1; i < max; i++) {
    const salt = pad(toHex(BigInt(i)), { size: 32 });
    const token = getContractAddress({
      opcode: "CREATE2", from: p.factory, salt: derivedSaltFor(p.admin, salt), bytecode,
    });
    if (token.toLowerCase() < paired) return { salt, predictedToken: token };
  }
  throw new Error("mineTokenSalt: no salt found in range");
}
