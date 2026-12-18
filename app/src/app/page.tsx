"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ClaimCard from "@/components/ClaimCard";
import Navbar from "@/components/Navbar";
import { claimSteps } from "../claim";
import { fmtAmount, fmtPct } from "../format";
import { fetchPoolSnapshot, type PoolSnapshot } from "../yield";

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
    a: "No. The lending venue belongs to an external platform. Nesrt is the routing and receipt layer. The position card shows the route so you can see where the stock goes.",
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
  const claimMetrics = [
    {
      label: "Pool yield",
      value: poolState === "reading" ? "Reading" : snapshot ? fmtPct(snapshot.apyPct) : "Unavailable",
      note: "Since inception, variable",
    },
    {
      label: "Vaulted",
      value:
        poolState === "reading"
          ? "Reading"
          : snapshot && vaulted !== null
            ? `${fmtAmount(vaulted, 4)} TSLAx`
            : "Unavailable",
      note: "Total deposits",
    },
    {
      label: "Yield accrued",
      value:
        poolState === "reading"
          ? "Reading"
          : snapshot && yieldAccrued !== null
            ? `${fmtAmount(yieldAccrued, 4)} TSLAx`
            : "Unavailable",
      note: "Borrower interest",
    },
  ];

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

        <ClaimCard
          className="hero-claim"
          title="Put idle stock to work."
          intro="Deposit stock. Nesrt routes it to external vaults. Borrowers pay interest. Withdraw whenever you choose."
          steps={claimSteps}
          metrics={claimMetrics}
          footer={
            snapshot
              ? "Live Devnet pool data. Pool yield is not annualized and moves with borrower demand."
              : "Live pool data is unavailable right now. This is a Devnet deployment."
          }
        />
      </section>

      <section id="how" className="section">
        <div className="shell">
          <div className="section-head">
            <h2>Four steps. One claim.</h2>
            <p className="lede">
              The stock enters Nesrt. It is routed to external vaults. Borrowers pay
              interest. You keep the claim and withdraw when you choose.
            </p>
          </div>
          <div className="route-list">
            <div className="route-row">
              <div>
                <h3>Deposit idle stock</h3>
                <p>
                  Move TSLAx into Nesrt in one transaction. The stock stays yours.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Route to external vaults</h3>
                <p>
                  Nesrt supplies the stock to an external lending venue as collateral.
                  Nesrt does not own that venue.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Earn borrower interest</h3>
                <p>
                  Borrowers pay interest to borrow against the stock. The return is
                  variable. It is not a fixed APY.
                </p>
              </div>
            </div>
            <div className="route-row">
              <div>
                <h3>Withdraw anytime</h3>
                <p>
                  Take the stock back to your wallet when you choose. The fee is 10% of
                  yield. Principal is returned in full.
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
