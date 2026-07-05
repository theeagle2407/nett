"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useReadContracts,
  useSignTypedData,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { sepolia } from "wagmi/chains";
import {
  NETT_ADDRESS,
  NETT_ABI,
  SEPOLIA_EXPLORER,
  ZERO_HANDLE,
  formatAmount,
  parseAmount,
} from "@/lib/config";
import { encryptAmount, getFhevm, publicDecrypt, userDecrypt } from "@/lib/fhevm";

const nettContract = { address: NETT_ADDRESS, abi: NETT_ABI } as const;

export default function ClearingFloor() {
  const { address, isConnected, chainId, connector } = useAccount();
  const { connect, connectors, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const [hoverChip, setHoverChip] = useState(false);
  const { switchChain } = useSwitchChain();

  const [fheReady, setFheReady] = useState(false);
  const [fheError, setFheError] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!isConnected || !connector) return;
    connector
      .getProvider()
      .then((provider) => getFhevm(provider))
      .then(() => setFheReady(true))
      .catch((e) => setFheError(e?.message || "FHE init failed"));
  }, [isConnected, connector]);

  const { data: membersData, refetch: refetchMembers } = useReadContract({
    ...nettContract,
    functionName: "getMembers",
  });
  const memberAddrs: string[] = membersData ? [...(membersData as any)[0]] : [];
  const memberNames: string[] = membersData ? [...(membersData as any)[1]] : [];
  const isMember =
    !!address && memberAddrs.some((a) => a.toLowerCase() === address.toLowerCase());
  const nameOf = (a: string) => {
    const i = memberAddrs.findIndex((x) => x.toLowerCase() === a.toLowerCase());
    return i >= 0 ? memberNames[i] : `${a.slice(0, 6)}…${a.slice(-4)}`;
  };

  const wrongNetwork = isConnected && chainId !== sepolia.id;

  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "0 20px" }}>
      <div className="frame" style={{ padding: "0 40px", minHeight: "100vh" }}>
        <nav
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "22px 0",
          }}
        >
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <svg width="22" height="22" viewBox="0 0 512 512" aria-hidden="true">
              <rect width="512" height="512" fill="var(--amber)" />
              <g stroke="#0B0B0E" strokeWidth="34" strokeLinecap="square">
                <line x1="88" y1="140" x2="252" y2="244" />
                <line x1="88" y1="217" x2="252" y2="251" />
                <line x1="88" y1="295" x2="252" y2="261" />
                <line x1="88" y1="372" x2="252" y2="268" />
              </g>
              <rect x="252" y="226" width="172" height="60" fill="#0B0B0E" />
            </svg>
            <span className="mono" style={{ fontSize: 15, fontWeight: 700, letterSpacing: 4 }}>
              NETT
            </span>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span
                className="live-dot"
                style={{ background: fheReady ? "var(--green)" : "var(--dim)" }}
              />
              <span className="mono" style={{ fontSize: 10.5, letterSpacing: 2, color: "var(--muted)" }}>
                {fheReady ? "FHE READY" : isConnected ? "FHE INIT…" : "FHE"}
              </span>
            </span>
            {mounted && isConnected && address ? (
              <button
                className="mono"
                onMouseEnter={() => setHoverChip(true)}
                onMouseLeave={() => setHoverChip(false)}
                onClick={() => disconnect()}
                style={{
                  fontSize: 11.5,
                  background: "transparent",
                  color: hoverChip ? "var(--red)" : "var(--muted)",
                  border: `0.5px solid ${hoverChip ? "var(--red)" : "var(--line)"}`,
                  padding: "5px 10px",
                  letterSpacing: 1,
                }}
              >
                {hoverChip
                  ? "DISCONNECT"
                  : `${isMember ? nameOf(address) + " · " : ""}${address.slice(0, 6)}…${address.slice(-4)}`}
              </button>
            ) : null}
          </div>
        </nav>
        <div className="rule" />

        {!mounted ? (
          <CenterNote text="Loading…" />
        ) : !isConnected ? (
          <div style={{ padding: "90px 0", textAlign: "center" }}>
            <div className="eyebrow" style={{ marginBottom: 26 }}>Connect a wallet</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 340, margin: "0 auto" }}>
              {connectors.map((c) => (
                <button
                  key={c.uid}
                  className="btn-ghost mono"
                  style={{ width: "100%", padding: "13px 0", fontSize: 13 }}
                  onClick={() => connect({ connector: c })}
                >
                  {c.name.toUpperCase()}
                </button>
              ))}
            </div>
            {connectError ? (
              <p className="mono" style={{ color: "var(--red)", fontSize: 11, marginTop: 18 }}>
                {(connectError as any)?.shortMessage || connectError.message}
              </p>
            ) : null}
          </div>
        ) : wrongNetwork ? (
          <div style={{ padding: "80px 0", textAlign: "center" }}>
            <p className="mono" style={{ color: "var(--muted)", fontSize: 13, marginBottom: 20 }}>
              Wrong network. NETT clears on Sepolia.
            </p>
            <button className="btn-primary" onClick={() => switchChain({ chainId: sepolia.id })}>
              SWITCH TO SEPOLIA
            </button>
          </div>
        ) : fheError ? (
          <CenterNote text={`FHE initialization failed — refresh to retry. ${fheError}`} />
        ) : !isMember ? (
          <RegisterPanel onDone={refetchMembers} memberCount={memberAddrs.length} />
        ) : (
          <Floor
            address={address!}
            memberAddrs={memberAddrs}
            nameOf={nameOf}
            fheReady={fheReady}
          />
        )}
      </div>
    </main>
  );
}

function CenterNote({ text }: { text: string }) {
  return (
    <div style={{ padding: "100px 0", textAlign: "center" }}>
      <p className="mono" style={{ color: "var(--muted)", fontSize: 13 }}>{text}</p>
    </div>
  );
}

// ---------------------------------------------------------------- register

function RegisterPanel({ onDone, memberCount }: { onDone: () => void; memberCount: number }) {
  const [name, setName] = useState("");
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) onDone();
  }, [isSuccess, onDone]);

  return (
    <div style={{ maxWidth: 460, margin: "90px auto", textAlign: "left" }}>
      <div className="eyebrow" style={{ marginBottom: 14 }}>Membership</div>
      <h1 style={{ fontSize: 40, fontWeight: 900, letterSpacing: "-1.8px", marginBottom: 10 }}>
        Join the clearing house.
      </h1>
      <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 30, lineHeight: 1.6 }}>
        {memberCount} of 8 seats taken. Your margin account is created encrypted — readable by you alone.
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Company name"
        maxLength={32}
        className="mono"
        style={{
          width: "100%",
          background: "var(--surface)",
          border: "0.5px solid var(--line)",
          color: "var(--text)",
          fontSize: 14,
          padding: "14px 16px",
          outline: "none",
          marginBottom: 14,
        }}
      />
      <button
        className="btn-primary"
        style={{ width: "100%" }}
        disabled={!name.trim() || isPending || isLoading}
        onClick={() => writeContract({ ...nettContract, functionName: "register", args: [name.trim()] })}
      >
        {isPending ? "CONFIRM IN WALLET…" : isLoading ? "REGISTERING ONCHAIN…" : "TAKE A SEAT"}
      </button>
      {error ? <ErrLine e={error} /> : null}
      {hash ? <TxLine hash={hash} done={isSuccess} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- main floor

function Floor({
  address,
  memberAddrs,
  nameOf,
  fheReady,
}: {
  address: string;
  memberAddrs: string[];
  nameOf: (a: string) => string;
  fheReady: boolean;
}) {
  const { signTypedDataAsync } = useSignTypedData();

  const { data: cycleId, refetch: refetchCycle } = useReadContract({
    ...nettContract,
    functionName: "cycleId",
  });
  const { data: obligationCount, refetch: refetchObCount } = useReadContract({
    ...nettContract,
    functionName: "obligationCount",
  });
  const { data: lastFaucetAt, refetch: refetchFaucetAt } = useReadContract({
    ...nettContract,
    functionName: "lastFaucetAt",
    args: [address as `0x${string}`],
  });
  const { data: freeH, refetch: r1 } = useReadContract({
    ...nettContract,
    functionName: "freeMarginOf",
    args: [address as `0x${string}`],
  });
  const { data: comH, refetch: r2 } = useReadContract({
    ...nettContract,
    functionName: "committedOf",
    args: [address as `0x${string}`],
  });
  const { data: inH, refetch: r3 } = useReadContract({
    ...nettContract,
    functionName: "inflowOf",
    args: [address as `0x${string}`],
  });
  const { data: pairsData, refetch: refetchPairs } = useReadContract({
    ...nettContract,
    functionName: "getActivePairs",
  });

  const refreshAll = () => {
    refetchCycle(); refetchObCount(); refetchFaucetAt(); r1(); r2(); r3(); refetchPairs();
  };

  const [clear, setClear] = useState<Record<string, bigint>>({});
  const [decrypting, setDecrypting] = useState(false);
  const [decErr, setDecErr] = useState("");

  const handles = [freeH, comH, inH].map((h) => (h as string) || ZERO_HANDLE);
  const isDecrypted = handles.some((h) => h !== ZERO_HANDLE) && handles.every((h) => clear[h] !== undefined);

  async function decryptPosition() {
    setDecrypting(true);
    setDecErr("");
    try {
      const res = await userDecrypt(handles, NETT_ADDRESS, address, signTypedDataAsync as any);
      setClear((p) => ({ ...p, ...res }));
    } catch (e: any) {
      setDecErr(e?.shortMessage || e?.message || "Decryption failed");
    } finally {
      setDecrypting(false);
    }
  }

  const debtors: string[] = pairsData ? [...(pairsData as any)[0]] : [];
  const creditors: string[] = pairsData ? [...(pairsData as any)[1]] : [];

  return (
    <>
      <section style={{ display: "grid", gridTemplateColumns: "1fr 1.35fr", alignItems: "stretch" }}>
        <div style={{ padding: "34px 40px 34px 0", borderRight: "0.5px solid var(--line)" }}>
          <PanelTitle t="YOUR POSITION" right={isDecrypted ? "DECRYPTED · ONLY YOU" : "SEALED"} />
          <PositionLine label="FREE MARGIN" handle={handles[0]} clear={clear} big />
          <PositionLine label="COMMITTED" handle={handles[1]} clear={clear} />
          <PositionLine label="INFLOW PENDING" handle={handles[2]} clear={clear} />
          <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
            <button
              className="btn-ghost"
              style={{ flex: 1, padding: "11px 0" }}
              disabled={!fheReady || decrypting}
              onClick={decryptPosition}
            >
              {decrypting ? "SIGNING…" : "DECRYPT AS " + address.slice(0, 6).toUpperCase()}
            </button>
            <FundButton lastFaucetAt={lastFaucetAt as bigint | undefined} onDone={refreshAll} />
          </div>
          {decErr ? <p className="mono" style={{ color: "var(--red)", fontSize: 11, marginTop: 10 }}>{decErr}</p> : null}
          <p className="mono" style={{ fontSize: 10.5, color: "var(--dim)", marginTop: 16, letterSpacing: 1 }}>
            EIP-712 USER DECRYPTION · CHAIN SEES CIPHERTEXT · TEST LIQUIDITY
          </p>
        </div>

        <div style={{ padding: "34px 0 34px 40px" }}>
          <PanelTitle
            t="RECORD OBLIGATION"
            right={`CYCLE #${cycleId !== undefined ? cycleId.toString().padStart(3, "0") : "—"}`}
          />
          {lastFaucetAt !== undefined && lastFaucetAt === 0n ? (
            <p className="mono" style={{ color: "var(--amber)", fontSize: 12, lineHeight: 1.8, padding: "16px 0" }}>
              FUND YOUR MARGIN FIRST. OBLIGATIONS WITHOUT MARGIN BACKING ARE
              CLAMPED TO ZERO UNDER FHE — THE CONTRACT CANNOT SEE THE SHORTFALL,
              ONLY GUARD AGAINST IT.
            </p>
          ) : (
            <ObligationForm
              address={address}
              memberAddrs={memberAddrs}
              nameOf={nameOf}
              fheReady={fheReady}
              onDone={refreshAll}
              freeMargin={clear[handles[0]]}
            />
          )}
        </div>
      </section>

      <div className="rule" />

      <section style={{ display: "grid", gridTemplateColumns: "1.35fr 1fr", alignItems: "stretch" }}>
        <div style={{ padding: "30px 40px 40px 0", borderRight: "0.5px solid var(--line)" }}>
          <PanelTitle
            t="OPEN OBLIGATIONS"
            right={`${obligationCount !== undefined ? obligationCount.toString() : "—"} PENDING`}
          />
          {debtors.length === 0 ? (
            <p className="mono" style={{ color: "var(--dim)", fontSize: 12, padding: "18px 0" }}>
              No open obligations this cycle.
            </p>
          ) : (
            debtors.map((d, i) => (
              <div
                key={`${d}-${creditors[i]}-${i}`}
                className="mono"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "12px 0",
                  borderBottom: "0.5px solid var(--line-soft)",
                  fontSize: 13,
                }}
              >
                <span style={{ color: "var(--text)" }}>
                  {nameOf(d)} <span style={{ color: "var(--dim)" }}>owes</span> {nameOf(creditors[i])}
                </span>
                <span className="redact">█████████</span>
              </div>
            ))
          )}
          <ClearButton
            disabled={!obligationCount || obligationCount === 0n}
            onDone={() => { refreshAll(); setClear({}); }}
          />
        </div>

        <div style={{ padding: "30px 0 40px 40px" }}>
          <PanelTitle t="CYCLE LEDGER" right="PUBLIC AGGREGATES" />
          <CycleLedger currentCycle={cycleId as bigint | undefined} />
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- pieces

function PanelTitle({ t, right }: { t: string; right?: string }) {
  return (
    <div
      className="mono"
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 10.5,
        letterSpacing: 2.5,
        color: "var(--muted)",
        marginBottom: 18,
      }}
    >
      <span style={{ color: "var(--amber)" }}>{t}</span>
      {right ? <span>{right}</span> : null}
    </div>
  );
}

function PositionLine({
  label,
  handle,
  clear,
  big,
}: {
  label: string;
  handle: string;
  clear: Record<string, bigint>;
  big?: boolean;
}) {
  const v = clear[handle];
  return (
    <div style={{ padding: "10px 0", borderBottom: "0.5px solid var(--line-soft)" }}>
      <div className="mono" style={{ fontSize: 10, letterSpacing: 2.5, color: "var(--muted)", marginBottom: 6 }}>
        {label}
      </div>
      {v !== undefined ? (
        <Scramble target={formatAmount(v)} size={big ? 30 : 18} />
      ) : (
        <span className="mono redact" style={{ fontSize: big ? 24 : 15 }}>
          {big ? "███████████" : "█████████"}
        </span>
      )}
    </div>
  );
}

function Scramble({ target, size }: { target: string; size: number }) {
  const [text, setText] = useState(target);
  useEffect(() => {
    const chars = "0123456789#x▮";
    let step = 0;
    const t = setInterval(() => {
      step++;
      if (step > 10) {
        setText(target);
        clearInterval(t);
        return;
      }
      setText(
        Array.from({ length: target.length }, () => chars[Math.floor(Math.random() * chars.length)]).join("")
      );
    }, 40);
    return () => clearInterval(t);
  }, [target]);
  return (
    <span className="mono" style={{ fontSize: size, color: "var(--text)" }}>
      {text} <span style={{ fontSize: 11, color: "var(--amber)" }}>cUSD</span>
    </span>
  );
}

function FundButton({ lastFaucetAt, onDone }: { lastFaucetAt?: bigint; onDone: () => void }) {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading, isSuccess } = useWaitForTransactionReceipt({ hash });
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (isSuccess) onDone();
  }, [isSuccess]);

  const readyAt = lastFaucetAt !== undefined ? Number(lastFaucetAt) + 3600 : 0;
  const cooling = now < readyAt;
  const mins = Math.ceil((readyAt - now) / 60);

  return (
    <div style={{ flex: 1 }}>
      <button
        className="btn-primary"
        style={{ width: "100%", padding: "11px 0" }}
        disabled={isPending || isLoading || cooling}
        onClick={() => writeContract({ ...nettContract, functionName: "fundMargin" })}
      >
        {isPending ? "CONFIRM…" : isLoading ? "FUNDING…" : cooling ? `COOLDOWN ${mins}M` : "FUND MARGIN +100K"}
      </button>
      {error ? <ErrLine e={error} /> : null}
      {hash ? <TxLine hash={hash} done={isSuccess} /> : null}
    </div>
  );
}

function ObligationForm({
  address,
  memberAddrs,
  nameOf,
  fheReady,
  onDone,
  freeMargin,
}: {
  address: string;
  memberAddrs: string[];
  nameOf: (a: string) => string;
  fheReady: boolean;
  onDone: () => void;
  freeMargin?: bigint;
}) {
  const others = memberAddrs.filter((a) => a.toLowerCase() !== address.toLowerCase());
  const [creditor, setCreditor] = useState("");
  const [amount, setAmount] = useState("");
  const [phase, setPhase] = useState<"idle" | "encrypting">("idle");
  const [localErr, setLocalErr] = useState("");
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) {
      onDone();
      setAmount("");
    }
  }, [isSuccess]);

  async function submit() {
    setLocalErr("");
    reset();
    let parsed: bigint;
    try {
      parsed = parseAmount(amount);
      if (parsed <= 0n) throw new Error("Amount must be positive");
      if (freeMargin !== undefined && parsed > freeMargin) {
        throw new Error("Exceeds your decrypted free margin - it would be clamped to zero onchain");
      }
    } catch (e: any) {
      setLocalErr(e.message);
      return;
    }
    try {
      setPhase("encrypting");
      const { handle, inputProof } = await encryptAmount(NETT_ADDRESS, address, parsed);
      setPhase("idle");
      writeContract({
        ...nettContract,
        functionName: "recordObligation",
        args: [creditor as `0x${string}`, handle, inputProof],
      });
    } catch (e: any) {
      setPhase("idle");
      setLocalErr(e?.message || "Encryption failed");
    }
  }

  const busy = phase === "encrypting" || isPending || isLoading;

  return (
    <div>
      <div className="mono" style={{ fontSize: 10, letterSpacing: 2.5, color: "var(--muted)", marginBottom: 8 }}>
        CREDITOR · TAP TO SELECT
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
        {others.length === 0 ? (
          <span className="mono" style={{ color: "var(--dim)", fontSize: 12 }}>
            Waiting for other members to join.
          </span>
        ) : (
          others.map((a) => (
            <button
              key={a}
              onClick={() => setCreditor(a)}
              className="mono"
              style={{
                background: creditor === a ? "var(--amber)" : "transparent",
                color: creditor === a ? "var(--bg)" : "var(--text)",
                border: `0.5px solid ${creditor === a ? "var(--amber)" : "var(--line)"}`,
                fontSize: 12,
                letterSpacing: 1,
                padding: "8px 14px",
              }}
            >
              {nameOf(a)}
            </button>
          ))
        )}
      </div>
      <div className="mono" style={{ fontSize: 10, letterSpacing: 2.5, color: "var(--muted)", marginBottom: 8 }}>
        AMOUNT · ENCRYPTED IN YOUR BROWSER
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="12,400.00"
          className="mono"
          style={{
            flex: 1,
            background: "var(--surface)",
            border: "0.5px solid var(--line)",
            color: "var(--text)",
            fontSize: 15,
            padding: "12px 14px",
            outline: "none",
          }}
        />
        <button className="btn-primary" disabled={!creditor || !amount || busy || !fheReady} onClick={submit}>
          {phase === "encrypting"
            ? "ENCRYPTING…"
            : isPending
            ? "CONFIRM…"
            : isLoading
            ? "RECORDING…"
            : "SEAL & RECORD"}
        </button>
      </div>
      {localErr ? <p className="mono" style={{ color: "var(--red)", fontSize: 11, marginTop: 10 }}>{localErr}</p> : null}
      {error ? <ErrLine e={error} /> : null}
      {hash ? <TxLine hash={hash} done={isSuccess} /> : null}
      <p className="mono" style={{ fontSize: 10.5, color: "var(--dim)", marginTop: 14, letterSpacing: 1, lineHeight: 1.8 }}>
        CLAMPED TO FREE MARGIN UNDER FHE · DECRYPT RIGHTS: YOU + CREDITOR ONLY
      </p>
    </div>
  );
}

function ClearButton({ disabled, onDone }: { disabled: boolean; onDone: () => void }) {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) onDone();
  }, [isSuccess]);

  return (
    <div style={{ marginTop: 26 }}>
      <button
        className="btn-primary"
        style={{ width: "100%", padding: "15px 0", fontSize: 14, letterSpacing: 2 }}
        disabled={disabled || isPending || isLoading}
        onClick={() => writeContract({ ...nettContract, functionName: "runClearingCycle" })}
      >
        {isPending ? "CONFIRM IN WALLET…" : isLoading ? "NETTING ON CIPHERTEXT…" : "RUN CLEARING CYCLE"}
      </button>
      {error ? <ErrLine e={error} /> : null}
      {hash ? <TxLine hash={hash} done={isSuccess} /> : null}
    </div>
  );
}

function CycleLedger({ currentCycle }: { currentCycle?: bigint }) {
  const cleared = currentCycle !== undefined ? Number(currentCycle) - 1 : 0;
  const ids = useMemo(() => {
    const out: number[] = [];
    for (let i = cleared; i >= 1 && out.length < 5; i--) out.push(i);
    return out;
  }, [cleared]);

  const { data: records } = useReadContracts({
    contracts: ids.map((id) => ({
      ...nettContract,
      functionName: "getCycleRecord",
      args: [BigInt(id)],
    })),
  });

  const [pub, setPub] = useState<Record<string, bigint>>({});

  useEffect(() => {
    if (!records) return;
    const handles: string[] = [];
    for (const r of records) {
      if (r.status === "success") {
        const [g, n] = r.result as any;
        if (g && g !== ZERO_HANDLE) handles.push(g);
        if (n && n !== ZERO_HANDLE) handles.push(n);
      }
    }
    if (handles.length === 0) return;
    publicDecrypt(handles)
      .then((res) => setPub((p) => ({ ...p, ...res })))
      .catch(() => {});
  }, [records]);

  if (ids.length === 0) {
    return (
      <p className="mono" style={{ color: "var(--dim)", fontSize: 12, padding: "18px 0" }}>
        No cycles cleared yet. History appears here with public gross/net aggregates.
      </p>
    );
  }

  return (
    <div>
      {ids.map((id, i) => {
        const r = records?.[i];
        if (!r || r.status !== "success") return null;
        const [g, n, obligations] = r.result as any;
        const gv = pub[g as string];
        const nv = pub[n as string];
        const compression =
          gv !== undefined && nv !== undefined && gv > 0n
            ? Number(((gv - nv) * 1000n) / gv) / 10
            : undefined;
        return (
          <div key={id} style={{ padding: "14px 0", borderBottom: "0.5px solid var(--line-soft)" }}>
            <div
              className="mono"
              style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginBottom: 8, letterSpacing: 1.5 }}
            >
              <span>CYCLE #{String(id).padStart(3, "0")}</span>
              <span>{obligations?.toString()} OBLIGATIONS</span>
            </div>
            <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--text)" }}>
                {gv !== undefined ? formatAmount(gv) : "…"}{" "}
                <span style={{ color: "var(--dim)", fontSize: 10 }}>GROSS</span>
              </span>
              <span style={{ color: "var(--dim)" }}>→</span>
              <span style={{ color: "var(--text)" }}>
                {nv !== undefined ? formatAmount(nv) : "…"}{" "}
                <span style={{ color: "var(--dim)", fontSize: 10 }}>NET</span>
              </span>
              <span style={{ color: "var(--green)" }}>
                {compression !== undefined ? `-${compression}%` : ""}
              </span>
            </div>
          </div>
        );
      })}
      <p className="mono" style={{ fontSize: 10.5, color: "var(--dim)", marginTop: 14, letterSpacing: 1, lineHeight: 1.8 }}>
        AGGREGATES COMPUTED ON CIPHERTEXT, PUBLISHED BY THE CONTRACT. INDIVIDUAL AMOUNTS STAY SEALED.
      </p>
    </div>
  );
}

function TxLine({ hash, done }: { hash: string; done: boolean }) {
  return (
    <p className="mono" style={{ fontSize: 11, marginTop: 10 }}>
      <span style={{ color: done ? "var(--green)" : "var(--muted)" }}>
        {done ? "CONFIRMED" : "PENDING"}
      </span>{" "}
      <a
        href={`${SEPOLIA_EXPLORER}/tx/${hash}`}
        target="_blank"
        rel="noreferrer"
        style={{ color: "var(--muted)", borderBottom: "1px solid var(--line)" }}
      >
        VIEW ON ETHERSCAN ↗
      </a>
    </p>
  );
}

function ErrLine({ e }: { e: any }) {
  const msg = e?.shortMessage || e?.message || "Transaction failed";
  return (
    <p className="mono" style={{ color: "var(--red)", fontSize: 11, marginTop: 10 }}>
      {msg.slice(0, 140)}
    </p>
  );
}
