"use client";

import { useAnchorWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { claimSteps } from "../../claim";
import { TSLAX_MINT } from "../../config";
import { friendlyError } from "../../errors";
import { recordFlow } from "../../flows";
import { fmtAmount, fmtPct } from "../../format";
import { buildDepositTx, buildWithdrawTx, toBaseUnits, toUiAmount } from "../../vault";
import ClaimCard from "@/components/ClaimCard";
import Navbar from "@/components/Navbar";
import OnboardingModal from "@/components/OnboardingModal";
import JupiterZapModal from "@/components/JupiterZapModal";
import Statement from "@/components/Statement";
import { ToastStack } from "@/components/Toasts";
import { useVaultData } from "@/hooks/useVaultData";

type ActionTab = "deposit" | "withdraw" | "zap";

export default function PositionPage() {
  const {
    connection,
    connected,
    publicKey,
    sendTransaction,
    balances,
    pool,
    positionValue,
    apy,
    refresh,
    refreshHistory,
    toasts,
    push,
    dismiss,
    providerState,
  } = useVaultData();
  const anchorWallet = useAnchorWallet();
  const [amount, setAmount] = useState("");
  const [tab, setTab] = useState<ActionTab>("deposit");
  const [busy, setBusy] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const rate = pool?.rate ?? null;

  useEffect(() => {
    if (!connected || !publicKey) return;
    try {
      if (!localStorage.getItem(`nesrt-onboarded-${publicKey.toBase58()}`)) {
        setShowOnboarding(true);
      }
    } catch {
      setShowOnboarding(true);
    }
  }, [connected, publicKey]);

  function closeOnboarding() {
    try {
      if (publicKey) localStorage.setItem(`nesrt-onboarded-${publicKey.toBase58()}`, "1");
    } catch {
      /* ignore */
    }
    setShowOnboarding(false);
  }

  async function submit(
    build: () => Promise<{ sig: string }>,
    flow?: "deposit" | "withdraw",
    retries = 1
  ) {
    const before = balances.tslax;
    setBusy(true);
    try {
      const { sig } = await build();
      const confirmation = await connection.confirmTransaction(sig, "confirmed");
      if (confirmation.value.err) {
        throw new Error(`Transaction failed on-chain: ${JSON.stringify(confirmation.value.err)}`);
      }
      setAmount("");
      await refresh();
      await refreshHistory();
      if (flow && publicKey && before !== null) {
        try {
          const afterAcc = await connection.getTokenAccountBalance(
            getAssociatedTokenAddressSync(new PublicKey(TSLAX_MINT), publicKey)
          );
          const after = BigInt(afterAcc.value.amount);
          if (flow === "deposit" && after < before) {
            recordFlow(publicKey.toBase58(), "in", before - after);
          } else if (flow === "withdraw" && after > before) {
            recordFlow(publicKey.toBase58(), "out", after - before);
          }
        } catch {
          /* balance read failed, profit falls back gracefully */
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      const transient =
        retries > 0 &&
        !/confirm/i.test(msg) &&
        (/blockhash|expired|timeout|429|rate.?limit|simulation failed|failed to fetch|not found|stale/i.test(msg));
      if (transient) {
        await new Promise((r) => setTimeout(r, 1200));
        setBusy(false);
        return submit(build, flow, retries - 1);
      }
      push(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  function onDeposit() {
    if (!publicKey || !anchorWallet) return;
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      push("Enter an amount greater than zero.");
      return;
    }
    void submit(async () => {
      const { tx, extraSigners } = await buildDepositTx(
        connection,
        publicKey,
        toBaseUnits(parsed)
      );
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const sig = await sendTransaction(
        tx,
        connection,
        extraSigners.length > 0 ? { signers: extraSigners } : undefined
      );
      return { sig };
    }, "deposit");
  }

  function onWithdraw(full: boolean) {
    if (!publicKey || !anchorWallet) return;
    if (balances.ntsla === null || balances.ntsla === 0n) {
      push("No position to withdraw.");
      return;
    }
    let shares = balances.ntsla;
    const withdrawAll = full || amount.trim() === "";
    if (!withdrawAll) {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        push("Enter an amount greater than zero.");
        return;
      }
      if (rate === null || rate <= 0) {
        push("Live rate is unavailable. Try again in a moment.");
        return;
      }
      const wanted = BigInt(Math.floor((parsed * 10 ** 6) / rate));
      if (wanted <= 0n) {
        push("That amount is too small to withdraw.");
        return;
      }
      if (wanted > balances.ntsla) {
        push("That amount is more than your position.");
        return;
      }
      shares = wanted;
    }
    const finalShares = shares;
    void submit(async () => {
      const { tx, extraSigners } = await buildWithdrawTx(
        connection,
        publicKey,
        finalShares
      );
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const sig = await sendTransaction(
        tx,
        connection,
        extraSigners.length > 0 ? { signers: extraSigners } : undefined
      );
      return { sig };
    }, "withdraw");
  }

  function useMaxDeposit() {
    if (balances.tslax !== null) setAmount(toUiAmount(balances.tslax).toString());
  }

  function useMaxWithdraw() {
    if (positionValue !== null) setAmount(positionValue.toString());
  }

  async function refreshAll() {
    await refresh();
    await refreshHistory();
  }

  async function onFaucet() {
    if (!publicKey) return;
    setBusy(true);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: publicKey.toBase58() }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "TSLAx faucet failed.");
      push("100 test TSLAx minted to your wallet.");
      await refresh();
    } catch (e) {
      push(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const walletTslax = balances.tslax !== null ? toUiAmount(balances.tslax) : null;
  const ntsla = balances.ntsla !== null ? toUiAmount(balances.ntsla) : null;
  const totalShares = pool ? Number(pool.totalSharesBase) : 0;
  const principalPerShare =
    pool && totalShares > 0 ? Number(pool.totalDepositsBase) / totalShares : null;
  const redeemable = ntsla !== null && rate !== null ? ntsla * rate : null;
  const estimatedPrincipal =
    ntsla !== null && principalPerShare !== null ? ntsla * principalPerShare : null;
  const estimatedYield =
    redeemable !== null && estimatedPrincipal !== null
      ? Math.max(0, redeemable - estimatedPrincipal)
      : null;
  const estimatedFee = estimatedYield !== null ? estimatedYield * 0.1 : null;
  const netIfWithdrawn =
    redeemable !== null && estimatedFee !== null ? redeemable - estimatedFee : null;

  const depositAmount = Number(amount);
  const depositValid =
    amount.trim() !== "" && Number.isFinite(depositAmount) && depositAmount > 0;
  const receiptEstimate =
    depositValid && rate !== null && rate > 0 ? depositAmount / rate : null;

  const withdrawAmount =
    amount.trim() === "" ? positionValue : Number(amount);
  const withdrawValid =
    withdrawAmount !== null && Number.isFinite(withdrawAmount) && withdrawAmount > 0;
  const withdrawPreview =
    withdrawValid && rate !== null && rate > 0 && principalPerShare !== null
      ? (() => {
          const shares = withdrawAmount / rate;
          const principal = shares * principalPerShare;
          const yieldPart = Math.max(0, withdrawAmount - principal);
          const fee = yieldPart * 0.1;
          return { shares, principal, yieldPart, fee, net: withdrawAmount - fee };
        })()
      : null;

  const show = (value: string, fallback = "Not connected") => (connected ? value : fallback);

  const claimMetrics = [
    {
      label: "Pool yield",
      value: apy !== null ? fmtPct(apy) : "Not available",
      note: "Since inception, variable",
    },
    {
      label: "Vaulted",
      value: !connected
        ? "No wallet"
        : redeemable !== null
          ? `${fmtAmount(redeemable, 4)} TSLAx`
          : "No position",
      note: connected ? "Current redemption value" : "Wallet not connected",
    },
    {
      label: "Yield accrued",
      value: !connected
        ? "No wallet"
        : estimatedYield !== null
          ? `${fmtAmount(estimatedYield, 4)} TSLAx`
          : "No yield",
      note: "Estimated share of yield",
    },
  ];

  const statementRows = [
    {
      label: "Wallet TSLAx",
      value: show(fmtAmount(walletTslax, 4)),
    },
    {
      label: "Vaulted nTSLA",
      value: show(fmtAmount(ntsla, 4)),
      note: "The receipt amount stays fixed.",
    },
    {
      label: "Redeemable value",
      value: show(`${fmtAmount(redeemable, 4)} TSLAx`),
      note: "At the current exchange rate.",
    },
    {
      label: "Estimated principal",
      value: show(`${fmtAmount(estimatedPrincipal, 4)} TSLAx`),
      note: "Average pool basis.",
    },
    {
      label: "Estimated yield",
      value: show(`${fmtAmount(estimatedYield, 4)} TSLAx`),
      note: "Variable. Not a fixed APY.",
    },
    {
      label: "Fee on yield",
      value: show(`${fmtAmount(estimatedFee, 4)} TSLAx`),
      note: "10% of estimated yield.",
    },
    {
      label: "Net if withdrawn",
      value: show(`${fmtAmount(netIfWithdrawn, 4)} TSLAx`),
      note: "Principal plus 90% of estimated yield.",
      strong: true,
    },
  ];

  return (
    <main>
      <Navbar />
      <div className="shell page">
        <header className="page-head">
          <div>
            <h1>Your position.</h1>
            <p className="lede">
              The stock stays yours. Nesrt routes it to external vaults, and you
              withdraw when you choose.
            </p>
          </div>
          {connected ? (
            <button className="btn btn-secondary btn-sm" onClick={() => void onFaucet()} disabled={busy}>
              {busy ? "Working" : "Get test TSLAx"}
            </button>
          ) : null}
        </header>

        <ClaimCard
          wide
          title="How your position works."
          intro="Your stock stays yours. Nesrt routes it to external vaults. Borrowers pay interest. You withdraw when you choose."
          steps={claimSteps}
          metrics={claimMetrics}
          footer={
            connected
              ? "Live values from your wallet and the Devnet pool."
              : "Connect a wallet to see your live position."
          }
        />

        {!connected ? (
          <section className="empty-state">
            <h2>Connect a wallet to open a position.</h2>
            <p>{providerState}</p>
            <p className="fine">
              Your wallet stays the owner. Nesrt never takes custody of your keys.
            </p>
          </section>
        ) : (
          <div className="position-grid">
            <Statement
              title="Position statement"
              meta={rate !== null ? `${rate.toFixed(6)} TSLAx per nTSLA` : "Live rate unavailable"}
              rows={statementRows}
              foot="Estimates use the current pool average basis. The contract sets the final fee at withdrawal. Principal is returned in full."
            />

            <section className="trade-panel" aria-label="Position actions">
              <div className="trade-panel-head">
                <div className="segmented" role="tablist" aria-label="Position action">
                  {(
                    [
                      ["deposit", "Deposit"],
                      ["withdraw", "Withdraw"],
                      ["zap", "Zap in"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={tab === key}
                      className={tab === key ? "segment segment-active" : "segment"}
                      onClick={() => {
                        setTab(key);
                        if (tab !== key) setAmount("");
                      }}
                      disabled={busy}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="fine">10% of yield only</span>
              </div>

              {tab === "zap" ? (
                <div className="zap-panel">
                  <p className="fine">
                    Start from SOL or USDC. The swap and the deposit happen in one flow.
                  </p>
                  <JupiterZapModal onDone={() => void refreshAll()} />
                </div>
              ) : (
                <div className="trade-form">
                  <label className="field">
                    <span className="field-label">
                      {tab === "deposit" ? "Deposit amount" : "Withdraw amount"}
                    </span>
                    <span className="amount-shell">
                      <input
                        className="amount-input"
                        type="number"
                        min="0"
                        step="any"
                        onWheel={(e) => e.currentTarget.blur()}
                        placeholder={tab === "deposit" ? "0.00" : "Empty for full position"}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        disabled={busy}
                      />
                      <span className="amount-unit">TSLAx</span>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={tab === "deposit" ? useMaxDeposit : useMaxWithdraw}
                        disabled={busy}
                      >
                        Max
                      </button>
                    </span>
                  </label>

                  {tab === "deposit" ? (
                    <div className="preview">
                      <div className="preview-row">
                        <span>Estimated receipt</span>
                        <strong className="mono">
                          {receiptEstimate !== null ? `${fmtAmount(receiptEstimate, 4)} nTSLA` : "Enter an amount"}
                        </strong>
                      </div>
                      <div className="preview-row">
                        <span>Deposit fee</span>
                        <strong>None</strong>
                      </div>
                      <div className="preview-row">
                        <span>Exit fee</span>
                        <strong>10% of yield</strong>
                      </div>
                    </div>
                  ) : withdrawPreview ? (
                    <div className="preview">
                      <div className="preview-row">
                        <span>Estimated principal</span>
                        <strong className="mono">{fmtAmount(withdrawPreview.principal, 4)} TSLAx</strong>
                      </div>
                      <div className="preview-row">
                        <span>Estimated yield</span>
                        <strong className="mono">{fmtAmount(withdrawPreview.yieldPart, 4)} TSLAx</strong>
                      </div>
                      <div className="preview-row">
                        <span>Fee on yield</span>
                        <strong className="mono">{fmtAmount(withdrawPreview.fee, 4)} TSLAx</strong>
                      </div>
                      <div className="preview-row preview-row--strong">
                        <span>Net to wallet</span>
                        <strong className="mono">{fmtAmount(withdrawPreview.net, 4)} TSLAx</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="fine">
                      {amount.trim() === ""
                        ? "Leave the amount empty to withdraw the full position."
                        : "Enter a valid amount to preview the withdrawal."}
                    </p>
                  )}

                  <div className="trade-actions">
                    {tab === "deposit" ? (
                      <button className="btn btn-primary btn-block" onClick={onDeposit} disabled={busy || !depositValid}>
                        {busy ? "Working" : "Deposit TSLAx"}
                      </button>
                    ) : (
                      <>
                        <button
                          className="btn btn-primary btn-block"
                          onClick={() => onWithdraw(false)}
                          disabled={busy || balances.ntsla === 0n}
                        >
                          {busy ? "Working" : "Withdraw TSLAx"}
                        </button>
                        <button
                          className="btn btn-secondary"
                          onClick={() => onWithdraw(true)}
                          disabled={busy || balances.ntsla === 0n}
                        >
                          Withdraw all
                        </button>
                      </>
                    )}
                  </div>

                  <p className="fine">
                    Your stock stays yours. The fee is taken from yield only. If the
                    lending route has no liquidity, the withdrawal fails and no fee is
                    taken.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {showOnboarding && connected ? (
          <OnboardingModal
            onFunded={() => {
              void refresh();
              void refreshHistory();
            }}
            onClose={closeOnboarding}
          />
        ) : null}
        <ToastStack toasts={toasts} onDismiss={dismiss} />
      </div>
    </main>
  );
}
