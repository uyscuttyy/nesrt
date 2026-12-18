"use client";

import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";

export default function OnboardingModal({
  onFunded,
  onClose,
}: {
  onFunded: () => void;
  onClose: () => void;
}) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function fund() {
    if (!publicKey) return;
    setBusy(true);
    setNote("");
    try {
      try {
        const sig = await connection.requestAirdrop(publicKey, 1_000_000_000);
        await connection.confirmTransaction(sig, "confirmed").catch(() => null);
      } catch {
        /* SOL airdrop is best-effort and often rate-limited */
      }
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: publicKey.toBase58() }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "TSLAx faucet failed.");
      onFunded();
      onClose();
    } catch (e) {
      setNote(e instanceof Error ? e.message.slice(0, 200) : "Funding failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
        <span className="data-label">Devnet</span>
        <h2 id="onboarding-title">Mock stock. Real mechanics.</h2>
        <p>
          TSLAx has no value. The vault, the receipt, the lending route, the oracle
          checks, and the fee math are real.
        </p>
        <dl className="terms terms-compact">
          <div className="term-row">
            <dt>Your wallet stays the owner</dt>
            <dd>Nesrt never takes custody of your keys.</dd>
          </div>
          <div className="term-row">
            <dt>nTSLA is the receipt</dt>
            <dd>The amount stays fixed. The redemption value grows.</dd>
          </div>
          <div className="term-row">
            <dt>The fee is 10% of yield</dt>
            <dd>Principal is returned in full.</dd>
          </div>
        </dl>
        <div className="modal-actions">
          <button className="btn btn-primary" disabled={busy} onClick={() => void fund()}>
            {busy ? "Funding" : "Fund test wallet"}
          </button>
          <button className="btn btn-secondary" onClick={onClose}>
            Skip for now
          </button>
        </div>
        {note ? <p className="form-note form-note--error">{note}</p> : null}
      </div>
    </div>
  );
}
