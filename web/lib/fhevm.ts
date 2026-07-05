"use client";

import { ZERO_HANDLE } from "./config";

// Lazily-initialized singleton around @zama-fhe/relayer-sdk/web.
// All FHE operations in the app flow through this module.

let instance: any = null;
let initPromise: Promise<any> | null = null;

export async function getFhevm(provider?: any): Promise<any> {
  if (instance) return instance;
  if (!initPromise) {
    if (!provider) throw new Error("FHE not initialized yet");
    initPromise = (async () => {
      const sdk = await import("@zama-fhe/relayer-sdk/web");
      await sdk.initSDK();
      instance = await sdk.createInstance({
        ...sdk.SepoliaConfig,
        network: provider,
      });
      return instance;
    })().catch((e) => {
      initPromise = null;
      throw e;
    });
  }
  return initPromise;
}

/** Encrypt a uint64 amount for the NETT contract. Returns handle + proof for the tx. */
export async function encryptAmount(
  contractAddress: string,
  userAddress: string,
  amount: bigint
): Promise<{ handle: `0x${string}`; inputProof: `0x${string}` }> {
  const fhe = await getFhevm();
  const input = fhe.createEncryptedInput(contractAddress, userAddress);
  input.add64(amount);
  const { handles, inputProof } = await input.encrypt();
  return {
    handle: toHex(handles[0]),
    inputProof: toHex(inputProof),
  };
}

export type SignTypedDataFn = (args: {
  domain: any;
  types: any;
  primaryType: string;
  message: any;
}) => Promise<string>;

/**
 * Decrypt handles the caller has ACL rights on, via the EIP-712 user-decryption flow.
 * Returns a map of handle -> clear bigint. Zero handles resolve to 0n without a network call.
 */
export async function userDecrypt(
  handles: string[],
  contractAddress: string,
  userAddress: string,
  signTypedData: SignTypedDataFn
): Promise<Record<string, bigint>> {
  const out: Record<string, bigint> = {};
  const live = handles.filter((h) => h && h !== ZERO_HANDLE);
  for (const h of handles) if (!live.includes(h)) out[h] = 0n;
  if (live.length === 0) return out;

  const fhe = await getFhevm();
  const { publicKey, privateKey } = fhe.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = 7;

  const eip712 = fhe.createEIP712(publicKey, [contractAddress], startTimestamp, durationDays);
  const signature = await signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: "UserDecryptRequestVerification",
    message: eip712.message,
  });

  const pairs = live.map((handle) => ({ handle, contractAddress }));
  const results = await fhe.userDecrypt(
    pairs,
    privateKey,
    publicKey,
    signature.replace("0x", ""),
    [contractAddress],
    userAddress,
    startTimestamp,
    durationDays
  );

  for (const h of live) {
    const v = results[h];
    out[h] = typeof v === "bigint" ? v : BigInt(v ?? 0);
  }
  return out;
}

/** Publicly decrypt handles marked publicly-decryptable onchain (cycle aggregates). */
export async function publicDecrypt(handles: string[]): Promise<Record<string, bigint>> {
  const out: Record<string, bigint> = {};
  const live = handles.filter((h) => h && h !== ZERO_HANDLE);
  for (const h of handles) if (!live.includes(h)) out[h] = 0n;
  if (live.length === 0) return out;

  const fhe = await getFhevm();
  const results = await fhe.publicDecrypt(live);
  const cv: Record<string, any> = results?.clearValues ?? results ?? {};
  const norm: Record<string, any> = {};
  for (const k of Object.keys(cv)) norm[k.toLowerCase()] = cv[k];
  for (const h of live) {
    const v = norm[h.toLowerCase()];
    if (v === undefined) continue; // leave unknown rather than fake a zero
    out[h] = typeof v === "bigint" ? v : BigInt(v);
  }
  return out;
}

function toHex(v: Uint8Array | string): `0x${string}` {
  if (typeof v === "string") return (v.startsWith("0x") ? v : `0x${v}`) as `0x${string}`;
  return `0x${Array.from(v)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}` as `0x${string}`;
}
