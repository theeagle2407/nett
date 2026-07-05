"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useReadContract } from "wagmi";
import { NETT_ADDRESS, NETT_ABI, SEPOLIA_EXPLORER } from "@/lib/config";

export default function Landing() {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [hoverChip, setHoverChip] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { data: cycleId } = useReadContract({
    address: NETT_ADDRESS, abi: NETT_ABI, functionName: "cycleId",
  });
  const { data: obligations } = useReadContract({
    address: NETT_ADDRESS, abi: NETT_ABI, functionName: "obligationCount",
  });
  const { data: membersData } = useReadContract({
    address: NETT_ADDRESS, abi: NETT_ABI, functionName: "getMembers",
  });
  const memberCount = membersData ? (membersData as any)[0].length : undefined;

  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "0 20px" }}>
      <div className="frame" style={{ padding: "0 40px" }}>

        <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "22px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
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
            <span className="mono" style={{ fontSize: 15, fontWeight: 700, letterSpacing: 4 }}>NETT</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, position: "relative" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span className="live-dot" />
              <span className="mono" style={{ fontSize: 10.5, letterSpacing: 2, color: "var(--muted)" }}>SEPOLIA</span>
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
                  padding: "6px 12px",
                  letterSpacing: 1,
                }}
              >
                {hoverChip ? "DISCONNECT" : `${address.slice(0, 6)}…${address.slice(-4)}`}
              </button>
            ) : (
              <button
                className="btn-ghost"
                style={{ padding: "8px 16px", fontSize: 12 }}
                onClick={() => setPickerOpen((v) => !v)}
              >
                CONNECT
              </button>
            )}
            {pickerOpen && !isConnected ? (
              <div
                style={{
                  position: "absolute",
                  top: 46,
                  right: 110,
                  background: "var(--surface)",
                  border: "0.5px solid var(--line)",
                  zIndex: 20,
                  minWidth: 200,
                }}
              >
                {connectors.map((c) => (
                  <button
                    key={c.uid}
                    className="mono"
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      background: "transparent",
                      border: "none",
                      borderBottom: "0.5px solid var(--line-soft)",
                      color: "var(--text)",
                      fontSize: 12,
                      letterSpacing: 1,
                      padding: "12px 14px",
                    }}
                    onClick={() => {
                      connect({ connector: c });
                      setPickerOpen(false);
                    }}
                  >
                    {c.name.toUpperCase()}
                  </button>
                ))}
              </div>
            ) : null}
            <Link href="/app">
              <button className="btn-primary" style={{ padding: "9px 18px", fontSize: 12 }}>LAUNCH APP</button>
            </Link>
          </div>
        </nav>

        <div className="rule" />

        <section style={{ display: "grid", gridTemplateColumns: "1.25fr 1fr", gap: 0, alignItems: "stretch" }}>
          <div style={{ padding: "68px 48px 68px 0", borderRight: "0.5px solid var(--line)" }}>
            <div className="eyebrow" style={{ marginBottom: 22 }}>Confidential clearing · FHE</div>
            <h1 style={{ fontSize: 66, fontWeight: 900, lineHeight: 0.98, letterSpacing: "-2.8px" }}>
              The clearing house that sees nothing.
            </h1>
            <p style={{ fontSize: 16, color: "var(--muted)", margin: "26px 0 36px", maxWidth: 380, lineHeight: 1.6 }}>
              Encrypted debts in. Net settlement out. The contract never learns a number.
            </p>
            <Link href="/app">
              <button className="btn-primary">ENTER THE CLEARING FLOOR</button>
            </Link>
          </div>

          <div style={{ padding: "68px 0 68px 48px", display: "flex", alignItems: "center" }}>
            <ClearingRecord />
          </div>
        </section>

        <div className="rule" />

        <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)" }} className="mono">
          <LiveCell k="CYCLE" v={cycleId !== undefined ? `#${cycleId.toString().padStart(3, "0")}` : "—"} />
          <LiveCell k="PENDING" v={obligations !== undefined ? obligations.toString() : "—"} borderLeft />
          <LiveCell k="MEMBERS" v={memberCount !== undefined ? String(memberCount) : "—"} borderLeft />
          <div style={{ padding: "20px 0 20px 26px", borderLeft: "0.5px solid var(--line)" }}>
            <div style={{ fontSize: 10, letterSpacing: 2.5, color: "var(--muted)", marginBottom: 8 }}>CONTRACT</div>
            <a href={`${SEPOLIA_EXPLORER}/address/${NETT_ADDRESS}`} target="_blank" rel="noreferrer"
              style={{ fontSize: 14, color: "var(--text)", borderBottom: "1px solid var(--line)" }}>
              {NETT_ADDRESS.slice(0, 8)}…{NETT_ADDRESS.slice(-4)} ↗
            </a>
          </div>
        </section>

        <div className="rule" />

        <section style={{ padding: "0" }}>
          <Row n="01" t="Post margin" d="Encrypted balance. Only you hold the key." />
          <Row n="02" t="Record obligations" d="Amounts encrypted in-browser. The chain stores ciphertext." rule />
          <Row n="03" t="Clear the cycle" d="One transaction nets everyone. Gross never moves." rule />
        </section>

        <div className="rule" />

        <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 0 26px" }} className="mono">
          <span style={{ fontSize: 11, letterSpacing: 2, color: "var(--muted)" }}>NETT · CONFIDENTIAL CLEARING</span>
          <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: "var(--dim)" }}>SEPOLIA TESTNET · TEST LIQUIDITY · ZAMA FHE</span>
        </footer>
      </div>
    </main>
  );
}

function LiveCell({ k, v, borderLeft }: { k: string; v: string; borderLeft?: boolean }) {
  return (
    <div style={{ padding: "20px 0 20px", paddingLeft: borderLeft ? 26 : 0, borderLeft: borderLeft ? "0.5px solid var(--line)" : "none" }}>
      <div style={{ fontSize: 10, letterSpacing: 2.5, color: "var(--muted)", marginBottom: 8 }}>{k}</div>
      <div style={{ fontSize: 22, color: "var(--text)" }}>{v}</div>
    </div>
  );
}

function Row({ n, t, d, rule }: { n: string; t: string; d: string; rule?: boolean }) {
  return (
    <div style={{
      display: "grid", gridTemplateColumns: "80px 240px 1fr", alignItems: "baseline",
      padding: "26px 0", borderTop: rule ? "0.5px solid var(--line-soft)" : "none",
    }}>
      <span className="mono" style={{ fontSize: 12, color: "var(--amber)" }}>{n}</span>
      <span style={{ fontSize: 19, fontWeight: 700, letterSpacing: "-0.3px" }}>{t}</span>
      <span style={{ fontSize: 14, color: "var(--muted)" }}>{d}</span>
    </div>
  );
}

function ClearingRecord() {
  return (
    <div className="tick" style={{ width: "100%", border: "0.5px solid var(--line)", background: "var(--surface)" }}>
      <div className="mono" style={{
        display: "flex", justifyContent: "space-between", padding: "12px 18px",
        borderBottom: "0.5px solid var(--line)", fontSize: 10.5, letterSpacing: 2, color: "var(--muted)",
      }}>
        <span>CLEARING RECORD</span>
        <span style={{ color: "var(--amber)" }}>SEALED</span>
      </div>
      <div className="mono" style={{ padding: "18px 18px 6px", fontSize: 13 }}>
        <RecordLine k="DEBTOR" v="0x4c…91af" />
        <RecordLine k="CREDITOR" v="0xd2…07be" />
        <RecordLine k="AMOUNT" v="█████████" redacted />
        <RecordLine k="CYCLE" v="#001" />
        <RecordLine k="DECRYPT RIGHTS" v="PARTIES ONLY" amber />
      </div>
      <div style={{ padding: "10px 18px 16px" }}>
        <svg viewBox="0 0 300 96" style={{ width: "100%", height: "auto", display: "block" }}
          aria-label="Six obligations net to two settlements">
          <g stroke="var(--dim)" strokeWidth="1" strokeDasharray="3 3" className="edge-gross">
            <line x1="24" y1="24" x2="130" y2="24" /><line x1="130" y1="34" x2="24" y2="34" />
            <line x1="24" y1="72" x2="130" y2="72" /><line x1="30" y1="40" x2="124" y2="66" />
            <line x1="124" y1="40" x2="30" y2="66" /><line x1="24" y1="48" x2="130" y2="48" />
          </g>
          <g className="edge-net">
            <line x1="170" y1="34" x2="276" y2="34" stroke="var(--amber)" strokeWidth="1.5" />
            <line x1="170" y1="62" x2="276" y2="62" stroke="var(--amber)" strokeWidth="1.5" />
            <polygon points="276,30 284,34 276,38" fill="var(--amber)" />
            <polygon points="276,58 284,62 276,66" fill="var(--amber)" />
          </g>
          <line x1="150" y1="12" x2="150" y2="84" stroke="var(--line)" strokeWidth="0.5" />
          <text x="77" y="92" textAnchor="middle" fill="var(--dim)" fontSize="8" letterSpacing="2"
            fontFamily="var(--font-mono), monospace">6 GROSS</text>
          <text x="223" y="92" textAnchor="middle" fill="var(--amber)" fontSize="8" letterSpacing="2"
            fontFamily="var(--font-mono), monospace">2 NET</text>
        </svg>
      </div>
    </div>
  );
}

function RecordLine({ k, v, redacted, amber }: { k: string; v: string; redacted?: boolean; amber?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "0.5px solid var(--line-soft)" }}>
      <span style={{ color: "var(--muted)", fontSize: 11, letterSpacing: 1.5 }}>{k}</span>
      <span className={redacted ? "redact" : ""} style={{ color: amber ? "var(--amber)" : redacted ? "var(--dim)" : "var(--text)", fontSize: 12.5 }}>{v}</span>
    </div>
  );
}
