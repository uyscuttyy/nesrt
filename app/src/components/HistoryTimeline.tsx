"use client";

import { VaultEvent } from "../history";
import { fmtAmount, shortSignature } from "../format";

function fmtDate(t: number | null): string {
  return t ? new Date(t * 1000).toLocaleDateString() : "Not available";
}

function fmtTime(t: number | null): string {
  return t
    ? new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Not available";
}

export default function HistoryTimeline({
  events,
  compact,
}: {
  events: VaultEvent[];
  compact?: boolean;
}) {
  const shown = compact ? events.slice(0, 5) : events;

  if (shown.length === 0) {
    return (
      <section className="empty-state empty-state--compact">
        <h2>No transactions yet.</h2>
        <p>Deposits and withdrawals appear here with explorer links.</p>
      </section>
    );
  }

  return (
    <section className="ledger-block">
      <div className="panel-head">
        <h2>Transaction history</h2>
        <span className="fine">{shown.length} records</span>
      </div>
      <div className="table-scroll">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Net amount</th>
              <th>Fee</th>
              <th>Date</th>
              <th>Transaction</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.signature}>
                <td>
                  <span className={e.kind === "deposit" ? "badge badge-in" : "badge badge-out"}>
                    {e.kind === "deposit" ? "Vault" : "Withdraw"}
                  </span>
                </td>
                <td className="mono">{fmtAmount(e.tslax, 6)} TSLAx</td>
                <td className="mono">
                  {e.kind === "deposit"
                    ? "None"
                    : e.treasuryFee === undefined || e.treasuryFee === null
                      ? "Not recorded"
                      : `${fmtAmount(e.treasuryFee, 6)} TSLAx`}
                </td>
                <td>
                  <span>{fmtDate(e.time ?? null)}</span>
                  <span className="fine">{fmtTime(e.time ?? null)}</span>
                </td>
                <td>
                  <a
                    className="mono tx-hash"
                    href={`https://explorer.solana.com/tx/${e.signature}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    title={e.signature}
                  >
                    {shortSignature(e.signature)}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
