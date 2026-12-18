"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ClaimLine from "@/components/ClaimLine";
import Navbar from "@/components/Navbar";
import { fmtAmount, fmtPct } from "../format";
import { fetchPoolSnapshot, type PoolSnapshot } from "../yield";

const claim = [
  {
    label: "Your stock",
    value: "TSLAx",
    note: "The stock stays yours.",
  },
  {
    label: "Receipt",
    value: "nTSLA",
    note: "Proof of the claim.",
  },
  {
    label: "Lending market",
    value: "External venue",
    note: "Nesrt routes it.",
  },
  {
    label: "Yield",
    value: "Borrower interest",
    note: "Variable, not fixed.",
  },
  {
    label: "Withdraw",
    value: "Your wallet",
    note: "When you choose.",
  },
];

const faqs = [
  {
    q: "What does pool yield mean?",
    a: "Lifetime yield in the pool divided by total deposits, read from the pool account. It is not an annualized Wall Street APY. It moves with borrower demand and dilutes when large deposits land.",
  },
  {
    q: "What does the fee apply to?",
    a: "The fee is 10% of yield only. Principal is returned in full. If a withdrawal has no yield, the fee is zero.",
  },
  {
    q: "What is nTSLA?",
    a: "The receipt for your vault position. Its amount stays fixed. Each nTSLA redeems for more TSLAx as yield accrues, and it can be traded in the nTSLA/USDC market.",
  },
  {
    q: "Where does the yield come from?",
    a: "Borrower interest. Nesrt routes the stock to an external lending venue as collateral. On Devnet the venue is a mock lender and interest is simulated by admin drips. On a live market, real borrower interest fills the same role.",
  },
  {
    q: "Does Nesrt own the lending venue?",
    a: "No. The lending venue belongs to an external platform. Nesrt is the routing and receipt layer. The claim line shows the route so you can see where the stock goes.",
  },
  {
    q: "Is this real money?",
    a: "No. Devnet mock assets have no value. The custody, routing, fee math, and oracle checks are real.",
  },
];

export default function Landing() {
  const [snapshot, setSnapshot] = useState<PoolSnapshot | null>(null);
  const [poolState, setPoolState] = useState<"reading" | "ready" | "unavailable">("reading");

  useEffect(() => {
    let alive = true;
    fetchPoolSnapshot()
      .then((next) => {
        if (!alive) return;
        setSnapshot(next);
        setPoolState("ready");
      })
      .catch(() => {
        if (alive) setPoolState("unavailable");
      });
    return () => {
      alive = false;
    };
  }, []);

  const vaulted = snapshot ? Number(snapshot.totalDepositsBase) / 1_000_000 : null;
  const yieldAccrued = snapshot ? Number(snapshot.yieldAccruedBase) / 1_000_000 : null;

  return (
    <main>
      <Navbar />

      <section className="shell hero">
        <div className="hero-copy">
          <h1>Your stocks stay yours.</h1>
          <p className="lede">
            Nesrt routes tokenized stocks to lending markets so they can earn while
            you keep the claim. You choose when to withdraw.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/app">
              Open your position
            </Link>
            <a className="btn btn-secondary" href="#how">
              See how it works
            </a>
          </div>
          <p className="fine">Devnet. Mock TSLAx. Real on-chain mechanics.</p>
        </div>

        <div className="hero-claim">
          <div className="hero-claim-head">
            <span className="data-label">The claim</span>
            <span className="fine">One position, five stations</span>
          </div>
          <ClaimLine stations={claim} />
          <div className="live-line">
            {poolState === "reading" ? (
              <span className="fine">Reading the pool.</span>
            ) : snapshot ? (
              <>
                <div className="live-line-row">
                  <span className="data-label">Pool yield since inception</span>
                  <strong className="mono">{fmtPct(snapshot.apyPct)}</strong>
                </div>
                <div className="live-line-row">
                  <span className="data-label">Vaulted</span>
                  <strong className="mono">{fmtAmount(vaulted, 4)} TSLAx</strong>
                </div>
                <div className="live-line-row">
                  <span className="data-label">Yield accrued</span>
                  <strong className="mono">{fmtAmount(yieldAccrued, 4)} TSLAx</strong>
                </div>
                <p className="fine">
                  Pool yield is not annualized. It moves with borrower demand.
                </p>
              </>
            ) : (
              <span className="fine">
                Live pool data is unavailable. This is a Devnet deployment.
              </span>
            )}
          </div>
        </div>
      </section>

      <section id="how" className="section">
        <div className="shell">
          <div className="section-head">
            <h2>One claim, five stations.</h2>
            <p className="lede">
              The stock enters the vault. A receipt proves the claim. Nesrt routes it
              to a lending market. Yield accrues. You withdraw.
            </p>
          </div>
          <div className="route-list">
            <div className="route-row">
              <div>
                <h3>Deposit the stock</h3>
                <p>
                  You deposit TSLAx in one transaction. You do not sell it and you do
                  not hand over the claim.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Receive the receipt</h3>
                <p>
                  nTSLA is minted to your wallet. Its amount stays fixed. Its
                  redemption value grows as yield accrues.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Route to lending</h3>
                <p>
                  Nesrt routes the stock to an external lending venue as collateral.
                  Nesrt does not own that venue.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Borrowers pay yield</h3>
                <p>
                  Borrower interest raises the value of each nTSLA. The return is
                  variable. It is not a fixed APY.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Withdraw the claim</h3>
                <p>
                  Withdraw to your wallet when you choose. The fee is 10% of yield.
                  Principal is returned in full.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="section-head">
            <h2>Read the terms before the yield.</h2>
            <p className="lede">
              The interface should make the important things hard to misread.
            </p>
          </div>
          <dl className="terms">
            <div className="term-row">
              <dt>You keep the claim</dt>
              <dd>
                nTSLA is your receipt. The stock remains yours. Withdraw when you
                choose.
              </dd>
            </div>
            <div className="term-row">
              <dt>Yield is variable</dt>
              <dd>
                Borrower demand sets the return. Pool yield is not a fixed APY and
                not a promise.
              </dd>
            </div>
            <div className="term-row">
              <dt>The fee is 10% of yield</dt>
              <dd>
                Principal is returned in full. The fee is taken only from earned
                yield at withdrawal.
              </dd>
            </div>
            <div className="term-row">
              <dt>Nesrt routes, it does not own the venue</dt>
              <dd>
                The lending market belongs to an external platform. On Devnet this
                is a mock lender. On a live market it is a live venue.
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="section-head">
            <h2>Questions, answered plainly.</h2>
          </div>
          <div className="faq-list">
            {faqs.map((faq) => (
              <details className="faq-item" key={faq.q}>
                <summary>{faq.q}</summary>
                <p>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="shell footer-inner">
          <p className="fine">
            Experimental software on Devnet. Mock assets, no value. Nothing here is
            an investment product.
          </p>
          <Link className="fine" href="/app">
            Open the position
          </Link>
        </div>
      </footer>
    </main>
  );
}
