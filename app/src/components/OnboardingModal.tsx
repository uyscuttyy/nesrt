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
      <div
        className="modal onboarding-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <h2 id="onboarding-title" className="onboarding-title">
          <span>Mock stock.</span> <span>Real mechanics.</span>
        </h2>
        <p className="onboarding-lede">
          <span className="onboarding-badge">Devnet</span> You are on a test
          network. TSLAx has no value. The custody, routing, oracle checks, and fee
          math are real.
        </p>

        <ul className="onboarding-facts">
          <li>
            <strong>Your wallet stays the owner</strong>
            <span>Nesrt never takes custody of your keys.</span>
          </li>
          <li>
            <strong>Yield is variable</strong>
            <span>Borrower demand sets the return. It is not a fixed APY.</span>
          </li>
          <li>
            <strong>The fee is 10% of yield</strong>
            <span>Principal is returned in full.</span>
          </li>
        </ul>

        <div className="modal-actions">
          <button
            className="btn btn-primary onboarding-primary"
            disabled={busy}
            onClick={() => void fund()}
          >
            {busy ? "Funding" : "Fund test wallet"}
          </button>
          <button className="btn btn-ghost onboarding-skip" onClick={onClose}>
            Skip for now
          </button>
        </div>

        <p className="onboarding-note">
          Adds test TSLAx and a little SOL on Devnet. No real value.
        </p>
        {note ? <p className="form-note form-note--error">{note}</p> : null}
      </div>
    </div>
  );
}
