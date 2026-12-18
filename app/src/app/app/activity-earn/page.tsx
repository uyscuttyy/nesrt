"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { ToastStack } from "@/components/Toasts";
import YieldChart from "@/components/YieldChart";
import HistoryTimeline from "@/components/HistoryTimeline";
import Statement from "@/components/Statement";
import { useVaultData } from "@/hooks/useVaultData";
import { deriveAddresses, toUiAmount } from "../../../vault";
import { fmtAmount, fmtPct } from "../../../format";
import { LB_PAIR_ADDRESS } from "../../../config";

export default function StatementPage() {
  const {
    connected,
    balances,
    pool,
    rate,
    apy,
    positionValue,
    profit,
    history,
    toasts,
    dismiss,
    providerState,
  } = useVaultData();
  const [tab, setTab] = useState<"earn" | "activity">("earn");

  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "activity" || t === "earn") setTab(t);
    } catch {
      /* ignore */
    }
  }, []);

  let advanced: ReturnType<typeof deriveAddresses> | null = null;
  try {
    advanced = deriveAddresses();
  } catch {
    advanced = null;
  }

  const profitText =
    profit === null
      ? "Not available"
      : `${profit >= 0 ? "+" : ""}${fmtAmount(profit, 6)} TSLAx`;

  const rows = [
    {
      label: "Position value",
      value: positionValue === null ? "Not available" : `${fmtAmount(positionValue, 6)} TSLAx`,
      note: "Vaulted nTSLA at the current rate. Wallet balance not included.",
    },
    {
      label: "Profit earned",
      value: profitText,
      note: "Position plus withdrawn minus deposited. Deposits never count as profit.",
    },
    {
      label: "Pool yield",
      value: fmtPct(apy),
      note: pool
        ? `${fmtAmount(toUiAmount(pool.yieldAccruedBase), 6)} TSLAx accrued on ${fmtAmount(toUiAmount(pool.totalDepositsBase), 6)} TSLAx deposited.`
        : "Live pool data is unavailable.",
    },
    {
      label: "Treasury fee",
      value: "10% of yield",
      note: "Taken at withdrawal. Principal is returned in full.",
    },
  ];

  return (
    <main>
      <Navbar />
      <div className="shell page">
        <header className="page-head">
          <div>
            <h1>Statement.</h1>
            <p className="lede">
              The record of what the stock earned and what left the wallet.
            </p>
          </div>
          <Link className="btn btn-secondary btn-sm" href="/app">
            Back to position
          </Link>
        </header>

        {!connected ? (
          <section className="empty-state">
            <h2>Connect a wallet to read the statement.</h2>
            <p>{providerState}</p>
          </section>
        ) : (
          <>
            <div className="segmented segmented-left" role="tablist" aria-label="Statement view">
              {(
                [
                  ["earn", "Earn"],
                  ["activity", "Activity"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  className={tab === key ? "segment segment-active" : "segment"}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "earn" ? (
              <div className="statement-layout">
                <Statement
                  title="Earn statement"
                  meta="Pool yield is not annualized"
                  rows={rows}
                  foot="The receipt amount stays fixed. Redemption value grows as borrower interest raises the exchange rate."
                />
                <div className="chart-block">
                  <YieldChart profit={profit} />
                </div>
                <section className="prose-block">
                  <h2>How yield works</h2>
                  <p>
                    Borrower interest is dripped into the pool and raises the price of
                    every share. One nTSLA redeems for more TSLAx over time. The current
                    exchange rate is{" "}
                    <span className="mono">
                      {rate === null ? "Not available" : `${rate.toFixed(6)} TSLAx per nTSLA`}
                    </span>
                    .
                  </p>
                  <p className="fine">
                    On Devnet, drips are simulated borrow interest posted by the protocol
                    crank. On a live market, real borrower interest fills the same slot.
                  </p>
                </section>
              </div>
            ) : (
              <div className="statement-layout">
                <TradeRow />
                <HistoryTimeline events={history} />

                <details className="advanced">
                  <summary>Protocol addresses</summary>
                  <dl className="mono-list">
                    <div>
                      <dt>Exchange rate</dt>
                      <dd>{rate === null ? "Not available" : `${rate.toFixed(6)} TSLAx per nTSLA`}</dd>
                    </div>
                    <div>
                      <dt>nTSLA balance</dt>
                      <dd>{balances.ntsla === null ? "Not available" : fmtAmount(toUiAmount(balances.ntsla), 6)}</dd>
                    </div>
                    <div>
                      <dt>Pool deposits</dt>
                      <dd>{pool ? `${fmtAmount(toUiAmount(pool.totalDepositsBase), 6)} TSLAx` : "Not available"}</dd>
                    </div>
                    <div>
                      <dt>Pool shares</dt>
                      <dd>{pool ? fmtAmount(toUiAmount(pool.totalSharesBase), 6) : "Not available"}</dd>
                    </div>
                    <div>
                      <dt>Pool yield accrued</dt>
                      <dd>{pool ? `${fmtAmount(toUiAmount(pool.yieldAccruedBase), 6)} TSLAx` : "Not available"}</dd>
                    </div>
                    {advanced ? (
                      <>
                        <div>
                          <dt>Vault state</dt>
                          <dd>{advanced.vaultState.toBase58()}</dd>
                        </div>
                        <div>
                          <dt>Vault authority</dt>
                          <dd>{advanced.authority.toBase58()}</dd>
                        </div>
                        <div>
                          <dt>Receipt mint</dt>
                          <dd>{advanced.receiptMint.toBase58()}</dd>
                        </div>
                        <div>
                          <dt>Mock pool</dt>
                          <dd>{advanced.mockPool.toBase58()}</dd>
                        </div>
                        <div>
                          <dt>Shares mint</dt>
                          <dd>{advanced.sharesMint.toBase58()}</dd>
                        </div>
                      </>
                    ) : null}
                  </dl>
                  <Link className="text-link" href="/app/pool">
                    Open Liquidity
                  </Link>
                </details>
              </div>
            )}
          </>
        )}
        <ToastStack toasts={toasts} onDismiss={dismiss} />
      </div>
    </main>
  );
}

function TradeRow() {
  if (!LB_PAIR_ADDRESS) return null;
  return (
    <div className="venue-row">
      <div>
        <span className="data-label">Trade nTSLA</span>
        <strong>nTSLA/USDC, 0.25% fee</strong>
        <span className="fine">
          Live DLMM pool on Devnet. Swap without withdrawing. Meteora may not show
          metadata or prices for unverified tokens, but the pool still works.
        </span>
      </div>
      <div className="venue-actions">
        <a
          className="btn btn-secondary btn-sm"
          href={`https://devnet.meteora.ag/dlmm/${LB_PAIR_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
        >
          Trade on Meteora
        </a>
        <a
          className="btn btn-ghost btn-sm"
          href={`https://explorer.solana.com/address/${LB_PAIR_ADDRESS}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
        >
          View pool
        </a>
      </div>
    </div>
  );
}
