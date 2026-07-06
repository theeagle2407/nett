<p align="center">
  <img src="docs/logo.png" width="96" alt="NETT" />
</p>

<h1 align="center">NETT — The clearing house that sees nothing</h1>

<p align="center">
  Confidential multilateral netting on Ethereum. Encrypted debts in, net settlement out.<br/>
  The contract computes the clearing — and never learns a number.
</p>

<p align="center">
  <a href="https://nett.vercel.app"><b>Live app</b></a> ·
  <a href="https://sepolia.etherscan.io/address/0x4083238174657f2517328E24D000F055d0873D70"><b>Contract on Sepolia</b></a> ·
  Built on the <a href="https://www.zama.org">Zama Protocol</a> (FHEVM)
</p>

---

## The problem

Businesses that trade with each other accumulate webs of mutual invoices. A owes B, B owes C, C owes A. Today every debt settles separately: more transfers, more cash locked up, weeks of float. Banks solved this a century ago with clearing houses — multilateral netting compresses the bulk of interbank settlement volume. Businesses have no access to it.

And it has never worked on a public blockchain, for one reason: **netting requires seeing everyone's obligations.** Publishing your payables onchain exposes every supplier relationship, every price, every volume. Existing attempts route around this with zero-knowledge proofs plus trusted execution environments — off-chain machinery and trusted hardware.

## The answer

Fully homomorphic encryption deletes the workaround. With Zama's FHEVM, the clearing computation runs **directly on ciphertext, inside a smart contract**:

1. **`register(name)`** — a company takes a seat at the clearing house (max 8 members).
2. **`fundMargin()`** — members hold margin in encrypted balances (`euint64`), exactly how real CCPs work. Only the member can decrypt their own figures.
3. **`recordObligation(creditor, encryptedAmount, proof)`** — the amount is encrypted in the debtor's browser before it touches the chain. Under FHE, the contract clamps the commitment to the debtor's free margin (`FHE.le` + `FHE.select`) — it guards against a shortfall it cannot see. Decrypt rights on each obligation: debtor + creditor only, enforced by the FHEVM ACL.
4. **`runClearingCycle()`** — one transaction nets every debt multilaterally: each member's balance adjusts by encrypted inflow minus encrypted outflow. Gross never moves.

### Selective transparency

After each cycle the contract publishes exactly two numbers, **computed on ciphertext** and made publicly decryptable: gross volume cleared and net value moved. The compression between them is the public proof of work done, while every individual obligation stays sealed forever. Not even the deployer can read a member's balance.

## Proof

Live cycle #001 on Sepolia, two obligations between two members:

```
43,400.00 cUSD gross  →  18,600.00 cUSD net   (-57.1% settlement compression)
```

<p align="center"><img src="docs/ledger.png" width="720" alt="Cycle ledger showing 43,400 gross netting to 18,600" /></p>

The same figures are asserted by the mock-FHE test suite, which replays the full flow — registration, funding, encrypted commitments, clearing, balance settlement, and the zero-clamp guard:

```
cd contracts
npx hardhat test test/NettClearingHouse.ts
# 2 passing — gross 43,400 / net 18,600 / balances 81,400 & 118,600
```

## How it flows

```
 browser                     Sepolia (FHEVM)                    relayer
 ───────                     ───────────────                    ───────
 encrypt amount  ──proof──►  recordObligation()
                             ├─ clamp to free margin (FHE)
                             ├─ commit escrow        (FHE add/sub)
                             └─ ACL: debtor+creditor only
                             runClearingCycle()
                             ├─ net = inflow − outflow (FHE, per member)
                             ├─ gross & netMoved → publicly decryptable
                             └─ individual amounts stay ciphertext
 read own figures ◄──EIP-712 user decryption───────────────────  ✓
 read cycle stats ◄──public decryption─────────────────────────  ✓
```

## Stack

| Layer | Tech |
|---|---|
| Contract | Solidity 0.8.27 · `@fhevm/solidity` 0.11 (`euint64`, ACL, public decryptability) |
| Chain | Ethereum Sepolia — [`0x4083238174657f2517328E24D000F055d0873D70`](https://sepolia.etherscan.io/address/0x4083238174657f2517328E24D000F055d0873D70) |
| Frontend | Next.js 16 · wagmi/viem · `@zama-fhe/relayer-sdk` (in-browser encryption, EIP-712 user decryption, public decryption) |
| Tests | Hardhat + `@fhevm/hardhat-plugin` mock mode |

## Run locally

```bash
# contracts
cd contracts && npm install
npx hardhat test test/NettClearingHouse.ts

# web
cd web && npm install
npm run dev   # http://localhost:3000 — needs an EVM wallet on Sepolia
```

## Honest notes

- **Margin-account model.** Members settle against encrypted internal margin accounts — faithful to how real clearing houses operate (members post margin at the CCP). Direct settlement in ERC-7984 confidential tokens (cUSDT) is the natural next step and the reason the season's composability thesis fits this design: encrypted invoices → FHE clearing → confidential token rails.
- **Test liquidity.** The margin faucet issues test units ("cUSD", 6 decimals) and is labeled as such in the app. Every number shown in the app is read from Sepolia or decrypted from onchain ciphertext — nothing is mocked in the UI.
- **Latency.** FHE transactions carry coprocessor time on Sepolia; the demo narrates these waits rather than hiding them.

## License

MIT
