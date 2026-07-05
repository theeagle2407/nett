import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

const M = 1_000_000n; // 6 decimals

describe("NettClearingHouse - full flow diagnostic", function () {
  let deployer: HardhatEthersSigner;
  let a: HardhatEthersSigner;
  let b: HardhatEthersSigner;
  let nett: any;
  let addr: string;

  before(async function () {
    [deployer, a, b] = await ethers.getSigners();
  });

  beforeEach(async function () {
    if (!fhevm.isMock) this.skip();
    const factory = await ethers.getContractFactory("NettClearingHouse");
    nett = await factory.deploy();
    addr = await nett.getAddress();
  });

  async function dec(handle: string, signer: HardhatEthersSigner): Promise<bigint> {
    if (handle === ethers.ZeroHash) return 0n;
    return await fhevm.userDecryptEuint(FhevmType.euint64, handle, addr, signer);
  }

  async function record(from: HardhatEthersSigner, to: string, amount: bigint) {
    const enc = await fhevm.createEncryptedInput(addr, from.address).add64(amount).encrypt();
    const tx = await nett.connect(from).recordObligation(to, enc.handles[0], enc.inputProof);
    await tx.wait();
  }

  it("replays the exact production flow", async function () {
    // register
    await (await nett.connect(a).register("Eagle")).wait();
    await (await nett.connect(b).register("Meridian")).wait();

    // fund both
    await (await nett.connect(a).fundMargin()).wait();
    await (await nett.connect(b).fundMargin()).wait();

    const freeA0 = await dec(await nett.freeMarginOf(a.address), a);
    const freeB0 = await dec(await nett.freeMarginOf(b.address), b);
    console.log("after funding      A free:", freeA0 / M, " B free:", freeB0 / M);
    expect(freeA0).to.eq(100_000n * M);
    expect(freeB0).to.eq(100_000n * M);

    // B owes A 12,400
    await record(b, a.address, 12_400n * M);
    const comB = await dec(await nett.committedOf(b.address), b);
    const owedBA = await dec(await nett.owedBetween(b.address, a.address), b);
    console.log("after B->A 12,400  B committed:", comB / M, " owed[B][A]:", owedBA / M);
    expect(comB).to.eq(12_400n * M);
    expect(owedBA).to.eq(12_400n * M);

    // A owes B 31,000
    await record(a, b.address, 31_000n * M);
    const comA = await dec(await nett.committedOf(a.address), a);
    console.log("after A->B 31,000  A committed:", comA / M);
    expect(comA).to.eq(31_000n * M);

    // clear
    await (await nett.connect(a).runClearingCycle()).wait();

    const rec = await nett.getCycleRecord(1);
    const pub: any = await fhevm.publicDecrypt([rec[0], rec[1]]);
    console.log("publicDecrypt result:", pub);
    const cv = pub.clearValues ?? pub;
    const lookup = (h: string) => BigInt(cv[h] ?? cv[h.toLowerCase()]);
    const gross = lookup(rec[0]);
    const net = lookup(rec[1]);
    console.log("cycle #1           gross:", gross / M, " net:", net / M, " obligations:", rec[2]);
    expect(gross).to.eq(43_400n * M);
    expect(net).to.eq(18_600n * M);

    const freeA1 = await dec(await nett.freeMarginOf(a.address), a);
    const freeB1 = await dec(await nett.freeMarginOf(b.address), b);
    console.log("after clearing     A free:", freeA1 / M, " B free:", freeB1 / M);
    expect(freeA1).to.eq(81_400n * M); // 100k - 31k + 12.4k
    expect(freeB1).to.eq(118_600n * M); // 100k - 12.4k + 31k
  });

  it("clamps to zero when obligation exceeds free margin (the footgun)", async function () {
    await (await nett.connect(a).register("Eagle")).wait();
    await (await nett.connect(b).register("Meridian")).wait();
    // a records WITHOUT funding
    await record(a, b.address, 12_400n * M);
    const comA = await dec(await nett.committedOf(a.address), a);
    console.log("unfunded record    A committed:", comA / M, "(expected 0 - clamp)");
    expect(comA).to.eq(0n);
  });
});
