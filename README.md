# Nesrt

**Put tokenized stock to work without giving up your claim.**

Nesrt is a single-asset yield vault for tokenized equities on Solana. Deposit `TSLAx`, receive a liquid `nTSLA` receipt, and withdraw principal plus any yield when the vault is open. Nesrt takes **10% of yield only** — never a slice of principal.

[**Live app**](https://nesrt-mu.vercel.app) · [Architecture](docs/architecture.md) · [Product notes](docs/prd.md) · [Runbook](docs/runbook.md) · [Engineering log](docs/handoff.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg) ![Network: Solana Devnet](https://img.shields.io/badge/network-Solana%20Devnet-brightgreen) ![Tests: 8/8](https://img.shields.io/badge/tests-8%2F8-success) ![Status: live on Devnet](https://img.shields.io/badge/status-live%20on%20Devnet-success)

**Jump to:** [What is Nesrt?](#what-is-nesrt) · [Try it](#try-it) · [How it works](#how-it-works) · [Architecture](#architecture) · [Proof](#proof-and-evidence) · [Run locally](#run-it-locally) · [Limitations](#limitations-and-path-to-production)

---

## What is Nesrt?

For a holder, Nesrt is one action: **deposit stock, hold a receipt, withdraw when you choose.**

The product model routes the stock into an external lending venue as collateral. Borrowers pay interest, the value of the lending position grows, and that growth belongs to the depositor through `nTSLA` — minus Nesrt's 10% performance fee on positive yield. On this Devnet deployment the venue is a labeled mock lender and yield is simulated.

> **In plain terms:** your `TSLAx` leaves your wallet and enters program custody. You receive `nTSLA` as your claim on the vault. The amount of `nTSLA` does not change; each `nTSLA` becomes redeemable for more `TSLAx` as yield accrues. When you withdraw, principal is returned and the fee is taken only from earned yield.

| If you are… | Start here |
|---|---|
| A holder who wants the short version | This section → [Try it](#try-it) → [How it works](#how-it-works) |
| A developer evaluating the build | [Architecture](#architecture) → [Proof and evidence](#proof-and-evidence) → [Run it locally](#run-it-locally) |
| Checking what is real versus simulated | [Devnet integrations](#devnet-integrations) → [Limitations and path to production](#limitations-and-path-to-production) |

### What Nesrt is not

Nesrt is deliberately narrow. It is **not** a DEX, an order book, a borrowing interface, a multi-asset basket, an investment adviser, or a promise of yield. It does not choose a lending venue for you at deposit time beyond the one configured in the vault, and it does not guarantee a return. On this deployment every asset is a Devnet mock with no value.

---

## Try it

**Devnet only.** Open [nesrt-mu.vercel.app](https://nesrt-mu.vercel.app) with a Solana wallet set to **Devnet**. The faucet mints test assets; they cannot be sold or redeemed for real money.

1. **Connect.** Desktop uses the Phantom browser extension. On iPhone or Android, **Connect** opens Nesrt inside Phantom's in-app browser, where the wallet session lives.
2. **Get test funds.** Click **Get test TSLAx** on `/app`. The faucet mints **100 TSLAx**, creates the token account if needed, and tops the wallet up to **0.01 SOL** for fees.
3. **Open a position.** On `/app`, choose **Deposit**, enter an amount, review the estimated `nTSLA` receipt, and confirm in your wallet.
4. **Check the claim.** `/app` shows your position, vaulted `nTSLA`, current redemption value, estimated yield and fee, and the full exit preview. `/app/activity-earn` shows your earn statement and on-chain activity.
5. **Exit when ready.** Choose **Withdraw** on `/app`. Leave the amount empty to withdraw the full position. The vault returns principal plus yield, less 10% of the yield, and burns the `nTSLA`.

The faucet, the test `TSLAx` mint, the yield source, and the price feed are the Devnet pieces. The custody model, receipt accounting, fee math, oracle checks, and transaction finality are real on-chain behavior.

If the oracle price is stale or the vault is paused, deposits and withdrawals fail closed until the price is refreshed or the vault is unpaused. On Devnet the crank refreshes the stub while a wallet is connected in the app.

### Wallet support

| Environment | What happens |
|---|---|
| Desktop browser | Connects with the **Phantom** extension. |
| iPhone or Android browser | With no injected Phantom, the button opens Nesrt in Phantom's in-app browser via Phantom's Browse link. Connect there; the original mobile browser tab cannot share that session. |
| Other wallets | Not supported in this build. Solflare, Backpack, and Wallet Standard discovery are not wired. |

---

## Why Nesrt exists

A tokenized stock sitting in a wallet earns nothing. Putting it to work normally means finding a lending venue, understanding collateral and reserve rules, watching utilization and health, and deciding when to leave. For a holder with one equity and a simple goal, most of that is noise.

Nesrt makes the narrow bet that **one asset, one receipt, and one exit path** is the useful abstraction:

| Holder job | Nesrt's job |
|---|---|
| Choose how much stock to deposit or withdraw | Route the stock, price the receipt, and settle the transaction |
| Keep a claim they can see and move | Issue a fixed-amount, composable `nTSLA` receipt |
| Know what the fee is | Charge **10% of positive yield only** and show the exit math before signing |
| Avoid stale-price surprises | Gate every deposit and withdrawal on a validated `TSLAx/USD` price |

The result is a position that can be held, redeemed, or taken to a secondary market without asking the holder to manage the lending position directly. Yield remains variable. It is not a fixed APY, and the dashboard label **Pool yield** means lifetime yield accrued in the pool divided by deposits — not an annualized return.

### The fee in one example

From the recorded proof run: after a **0.2 TSLAx** yield drip moved the pool rate to **1.05**, **2 nTSLA** redeemed for **2.10 TSLAx**:

- Principal returned: **2.00 TSLAx**
- Yield earned: **0.10 TSLAx**
- Treasury fee (10% of yield): **0.01 TSLAx**
- Paid to the holder: **2.09 TSLAx**

If there is no yield, there is no fee. The fee is calculated at withdrawal from the redeemed amount.

---

## How it works

```text
wallet → deposit TSLAx → vault custody → CPI into lending pool
       → nTSLA minted 1:1 against pool shares received
       → yield raises the pool share rate
       → withdraw: redeem shares → validate TSLAx/USD price
       → principal + yield − 10% of yield → holder receives the rest
```

### Deposit

1. The holder signs a deposit from `/app`.
2. `TSLAx` moves from the holder's token account to the vault's custody account.
3. The vault calls the configured lending pool by CPI. The pool accepts the liquidity and mints pool shares to the vault's custody account.
4. The vault verifies that shares were actually received, then mints the same number of `nTSLA` receipt tokens to the holder.
5. Vault state records the principal and shares; the holder's `nTSLA` amount stays fixed until they transfer or withdraw it.

### Yield

The lending pool's share value grows as yield accrues. A fixed `nTSLA` balance therefore redeems for more `TSLAx` over time. On Devnet, the lending venue is a mock lender and yield is simulated: an admin-side crank calls `drip_yield` with a small fixed amount. That demonstrates the accounting and fee path; it is not evidence of real borrower demand or market yield.

### Withdraw

1. The holder signs a withdrawal in `TSLAx` or as a full-position exit.
2. The vault checks that it is not paused and validates a fresh `TSLAx/USD` price.
3. The vault redeems the corresponding pool shares and confirms that `TSLAx` arrived in custody.
4. The vault separates principal from yield, sends 10% of the yield to the treasury PDA, and pays the remainder plus principal to the holder.
5. The receipt tokens are burned and vault accounting is updated.

### Trade

`nTSLA` is an SPL token with a live `nTSLA/USDC` DLMM pair on Meteora Devnet. The pair was created with the 0.25% fee tier and seeded 10 + 10 Spot. There is **no in-app swap** today; trading happens through the external Meteora market, whose Devnet UI intermittently fails to resolve the pair even though the account is live.

---

## Architecture

```mermaid
flowchart LR
  Holder["Holder wallet"]
  App["Nesrt web app<br/>Next.js"]
  API["Next.js API routes<br/>faucet · zap · crank · Pyth post · Helius"]
  Vault["vault program<br/>custody · fees · oracle gate"]
  Lender["mock_lender v2<br/>pool shares · yield"]
  Receipt["nTSLA mint"]
  Treasury["treasury PDA<br/>10% of yield"]
  Oracle["oracle gate<br/>Pyth Hermes update or Devnet stub"]
  Meteora["Meteora nTSLA/USDC"]

  App -->|"connect + sign requests"| Holder
  Holder -->|"signs deposit / withdraw"| Vault
  App -->|"reads balances, pool, history"| Vault
  App -->|"server-side actions"| API
  API -->|"faucet mint · zap payment verification"| Holder
  API -->|"drip_yield · stub refresh"| Lender
  Vault <-->|"CPI supply / redeem"| Lender
  Vault -->|"mint / burn"| Receipt
  Vault -->|"10% of positive yield"| Treasury
  Vault -->|"price + freshness check"| Oracle
  Receipt -.->|"tradeable"| Meteora
```

### On-chain

| Program | Address | Responsibility |
|---|---|---|
| Vault | `DiUKSs93G6wBb5FZCjJ8NhknkaVDQht1yeeCTM8K8yPB` | Custody, deposit/withdraw accounting, `nTSLA` minting and burning, fee skim, pause, oracle gate, admin controls |
| Mock lender v2 | `7fssoWBo1sjse4es9moMpMZm6Hpa9Kzb7U5KXXpYpp4g` | Pool accounting, pool shares, simulated yield accrual |

The vault exposes 12 instructions: 9 admin/configuration functions plus `deposit`, `withdraw`, and `crank_yield`. The mock lender exposes 5: pool initialization, liquidity deposit, collateral redemption, `ping`, and `drip_yield`. The vault pins the pool, share mint, collateral mint, and lending program by key and verifies both sides of every CPI (shares received on deposit; liquidity received on redeem).

### Devnet addresses

| Component | Address |
|---|---|
| TSLAx mint (Devnet mock) | `4Dimn4s78herJKGhD3oxMMGbZcjirgwt376tdjq4HevA` |
| Vault program | `DiUKSs93G6wBb5FZCjJ8NhknkaVDQht1yeeCTM8K8yPB` |
| Mock lender program | `7fssoWBo1sjse4es9moMpMZm6Hpa9Kzb7U5KXXpYpp4g` |
| Mock pool | `6TdFhCAHbod21bm7BCenz3fEAgfTQr1BGri7Mzjie9Nx` |
| Mock pool shares mint | `6s2qM9MbCgcZzfdEmYt9PnvoYLpuF91PGCZ3T5noquAg` |
| nTSLA receipt mint | `AMXCrrSXNASso6ANoFsk2zAPUKimGvcCagVfx4Ev5hRA` |
| Treasury PDA | `CEHuKwAgZp4aaynTo1oivCYT7nRGnWVRW9kSGd5MLmM4` |
| Pyth stub PDA | `2cXuUBQRjeDTJMCXVrq17VrS36spJcyXhxP6AE3HfKoZ` |
| Meteora nTSLA/USDC pair | `3iCpUt4RPQ2gzjAN55w3tuar1Qa4YaH4qqD3LZxJtfUM` |

### App and data flow

- **Framework:** Next.js `14.2.5` App Router with React 18 and TypeScript.
- **Wallet:** `@solana/wallet-adapter-react` with `PhantomWalletAdapter` only.
- **Reads:** direct RPC reads of token accounts, vault state, and the pool account; the pool snapshot calculates rate as `(deposits + accrued yield) / shares` and displays simple accrued yield as a percentage of deposits, explicitly not annualized.
- **Writes:** wallet-signed vault transactions plus server-signed Devnet helpers for the faucet, simulated yield crank, fixed-rate zap fallback, and oracle posting.
- **History:** two-tier feed — Helius webhook events when delivered, with an RPC scan of the wallet's vault transactions as fallback.

### Routes

| Route | Purpose |
|---|---|
| `/` | Product landing page, live pool snapshot, terms, and FAQ |
| `/app` | Position dashboard: deposit, withdraw, Zap in, statement, activity, action receipts |
| `/app/activity-earn` | Earn statement and Activity tabs, including pool rate and history |
| `/app/pool` | Pool studio for creating and seeding the `nTSLA/USDC` Meteora pair |
| `/api/faucet` | Mints 100 test TSLAx and tops SOL up to 0.01 |
| `/api/zap` | Verifies a SOL/USDC payment and mints TSLAx at the labeled Devnet fallback rate |
| `/api/crank` | Rate-limited simulated yield drip and stub-oracle refresh |
| `/api/pyth/post` | Builds a Pyth Hermes price-update transaction when configured |
| `/api/webhooks/helius` | Receives Enhanced webhook transactions with an optional shared secret |

For a deeper design walkthrough, see [`docs/architecture.md`](docs/architecture.md). For product requirements and status, see [`docs/prd.md`](docs/prd.md).

---

## Proof and evidence

### Live Devnet state

Read directly from chain on **December 19, 2026**. These figures change as the pool is used or the crank runs.

| Metric | Value | Source |
|---|---:|---|
| Pool deposits | **342.310345 TSLAx** | `mock_lender` pool account |
| Pool yield accrued | **0.85308 TSLAx** | `mock_lender` pool account |
| Share rate | **1.002492 TSLAx per nTSLA** | `(pool deposits + yield) / shares` |
| Pool yield shown | **0.25%** since inception, not annualized | `yield accrued / deposits` |
| Vault-tracked principal | **340.310345 TSLAx** | `VaultState` |
| nTSLA outstanding | **340.310345 nTSLA** | nTSLA mint supply |
| Lifetime fee skimmed | **0.399687 TSLAx** | `VaultState` and treasury balance |
| Protocol fee | **1,000 bps (10% of yield)** | `VaultState.protocol_fee_bps` |
| Paused | **false** | `VaultState.is_paused` |

### Confirmed transactions

Each transaction below is confirmed on Solana Devnet. They prove the on-chain mechanics; they are not production-market activity.

| Case | Result | Transaction |
|---|---|---|
| Deposit 2 TSLAx → 2 nTSLA (2,000,000 base units) | Executed; shares verified | [55xNRf…nxRrj6](https://explorer.solana.com/tx/55xNRf8FNsv95bEcwxWEd51dFmAMKwH5wtoyy5PoveDBWDDoEpJhqZbUU2qYHEsH7CyVqrwxPmHxNMnxRrj6AzX6?cluster=devnet) |
| Drip 0.2 yield → rate 1.05 | Executed; share rate moved to 1.05 | [2o8v9F…36SDP4](https://explorer.solana.com/tx/2o8v9FZjcfwA2AgYPdFAKhm8ATJBm3gDH2M6RCnDJUgnPtXiipUwLdjStaSFGMFpp5cGj27CbXoMxCKaw36SDP4m?cluster=devnet) |
| Withdraw all → 2.09 user + 0.01 treasury | Exact 10% skim; receipt burned | [56nyNZ…MPmSdM](https://explorer.solana.com/tx/56nyNZKtvTRh7mCa9GTx8CsvG6KT2EeFWcCnFtuTaZmsa2kNSHqF1CGcEpsHjAtRnm1T4JaYK5wWNnY7MPmSdMmK?cluster=devnet) |
| Zap 0.02 SOL → 0.2 TSLAx → nTSLA | 400/409 guards verified; exact math | [TNH52D…eMxQ4k](https://explorer.solana.com/tx/TNH52DebxknvJrFsbyavonHuHiGY2usmvJTB6oLgnXNDqhpVGL3jozA7oJyKFy5gmG2PHpSdhTVL8GeMxQ4kosu?cluster=devnet) |
| Meteora pair created (0.25% fee) | Account live, owned by DLMM program | [5eyaUV…d4xnep](https://explorer.solana.com/tx/5eyaUV46Rr3aS3gqTB6AfhGNY9pHxX32ajsEx8FuFctebdgrmKrRkgdRw5284mgjV5Tu21MxTXHeuqNHd4xneppM?cluster=devnet) |
| Pool seeded 10 + 10 Spot | Position live | [5cAA3q…TMfK2](https://explorer.solana.com/tx/5cAA3qTh556pAZ82NkHFjQanZwZtwjZ6MyuHnzoEooXWEP3sqnUW8q91jtVhNQjeqRMavqrJSKSnHXM2jCvTMfK2?cluster=devnet) |

### Recorded proof-run snapshot

These were the figures recorded when the proof transaction set was captured. They are preserved as the original evidence record and are **not** the current pool state above:

- Pool: **30.2 TSLAx deposits**, **0.479 TSLAx** accrued yield, rate above 1.0 and rising with drips.
- Treasury: **0.022056 TSLAx** skimmed across withdrawals — traceable to the 10% fee line.
- Tests: **8/8 Anchor integration tests pass on Devnet** — deployment accounts, stub price posting, deposit minting, zero-amount rejection, yield accrual, gated withdrawal and skim, plus an informational Hermes probe.
- Builds: `cargo build-sbf` clean for both programs; `npx tsc --noEmit` and `npm run build` clean.

The test suite writes to the shared Devnet deployment: it posts a stub price, deposits, drips yield, and withdraws. Run it only with the admin keypair and with that side effect in mind.

---

## Devnet integrations

| Component | Devnet status | What changes for production |
|---|---|---|
| Mock lender v2 | Live. Implements pool shares, supply/redeem, and admin `drip_yield`; yield is simulated. | Replace with an audited external lending venue integration and real risk controls. |
| Pyth Hermes pull | Code path implemented for a real `PriceUpdateV2` with feed ID, 60-second freshness, and full verification; needs Hermes credentials. | Configure a paid Hermes feed; remove the admin stub path from the production deployment. |
| Pyth stub oracle | Live. Admin posts a `$250` reference price; deposits and withdrawals accept it within a 24-hour window. | Devnet only. |
| Meteora DLMM | Live `nTSLA/USDC` pair, 0.25% fee, seeded 10 nTSLA + 10 USDC. No in-app swap or vault CPI. | Deep liquidity, aggregator routing, and reliable indexing; the Devnet UI intermittently reports the live pair as missing. |
| Jupiter v6 | Quote/swap code is wired for SOL/USDC → TSLAx where a route exists. Devnet has no TSLAx route, so it falls back to a labeled fixed-rate mint. | Remove the fixed-rate mint and route through live swap infrastructure. |
| Zap fallback | Server verifies the SOL/USDC payment before minting at **1 SOL = 10 TSLAx** and **1 USDC = 1 TSLAx**. These are faucet rates, not market prices. | Mainnet should use real Jupiter quotes only. |
| Simulated yield crank | `/api/crank` drips **0.05 TSLAx per activation**, at most once every 5 minutes, and refreshes the stub oracle if older than 12 hours. | Delete in production; real yield comes from the lending venue. |
| Helius webhook | Receiver implemented with optional shared-secret auth and a 200-event in-memory ring; RPC fallback works without it. Delivery needs a public URL and key. | Persistent database, authenticated delivery, and monitoring. |
| Squads V4 | Multisig setup exists; the on-chain vault admin is still a single key, so the transfer is pending. | Complete and verify the admin transfer; define upgrade and pause procedures. |

Where each integration lives:

| Integration | Main code |
|---|---|
| Vault, fee, oracle gate | [`programs/vault/src/lib.rs`](programs/vault/src/lib.rs) (`require_fresh_tslax_price`, `deposit`, `withdraw`) |
| Mock lender | [`programs/mock_lender/src/lib.rs`](programs/mock_lender/src/lib.rs) |
| Pool read + rate math | [`app/src/yield.ts`](app/src/yield.ts) |
| Faucet | [`app/src/app/api/faucet/route.ts`](app/src/app/api/faucet/route.ts) |
| Zap / fixed fallback | [`app/src/app/api/zap/route.ts`](app/src/app/api/zap/route.ts), [`app/src/components/JupiterZapModal.tsx`](app/src/components/JupiterZapModal.tsx) |
| Simulated crank + stub refresh | [`app/src/app/api/crank/route.ts`](app/src/app/api/crank/route.ts) |
| Hermes posting | [`app/src/pyth.ts`](app/src/pyth.ts), [`app/src/app/api/pyth/post/route.ts`](app/src/app/api/pyth/post/route.ts) |
| Activity history | [`app/src/history.ts`](app/src/history.ts), [`app/src/app/api/webhooks/helius/route.ts`](app/src/app/api/webhooks/helius/route.ts) |
| Meteora pool studio | [`app/src/app/app/pool/page.tsx`](app/src/app/app/pool/page.tsx) |

---

## Security model

Nesrt is **unaudited Devnet software**. The controls below are implemented and exercised by tests; they are not a substitute for an independent audit.

- **Program custody.** User funds and pool shares are held in PDAs controlled by the vault program. The vault signs CPIs with explicit PDA seeds and pinned program/account keys.
- **Verified CPI outcomes.** A deposit must increase the vault's pool-share balance before `nTSLA` is minted. A withdrawal must increase the vault's TSLAx custody before accounting or payouts proceed.
- **Fee isolation.** The protocol fee is calculated from the positive yield portion only, capped by `protocol_fee_bps / 10,000` (currently 1,000 bps). Principal is accounted for separately; no fee is collected when yield is zero.
- **Oracle gate.** Deposit and withdraw both require the configured TSLAx/USD feed, a positive price, and fresh data. Hermes updates use a 60-second maximum age; the Devnet stub uses 24 hours. A stale or mismatched feed fails the transaction.
- **Pause and admin controls.** An admin can pause flows and change configuration; pause is checked on deposit, withdraw, and crank paths. Admin-only actions are separate instructions.
- **Server keys.** Faucet, crank, and zap-mint signing keys live in server-side environment variables and are never sent to the browser.
- **Zap payment verification.** The zap endpoint checks an on-chain SOL or USDC payment to the treasury before minting and keeps an in-memory set of consumed signatures. That replay set is not durable across serverless instances and is not production-grade.

### Trust boundaries

| Boundary | What crosses it |
|---|---|
| Wallet ↔ app | The app requests signatures; the private key never leaves the wallet. The connected wallet can see every transaction before approving it. |
| App ↔ server routes | Requests contain the wallet address, amounts, and payment signatures. Server routes return signatures or serialized transactions; secret keys stay on the server. |
| Holder ↔ vault | The holder receives `nTSLA`; the vault's PDAs hold the underlying TSLAx and pool shares. Redemption value is determined by pool accounting and the fee rule. |
| Vault ↔ lender | The vault calls only the pinned mock-lender program and validates account keys, minted shares, and redeemed liquidity. |
| Vault ↔ oracle | Every priced flow receives the oracle account and rejects the transaction when the feed or timestamp is invalid. |

---

## Run it locally

### Web app

Requires Node `18.17+` (Node 20 recommended).

```bash
cd app
npm install
cp .env.example .env.local
```

Fill in at least `NEXT_PUBLIC_TSLAX_MINT` (`4Dimn4s78herJKGhD3oxMMGbZcjirgwt376tdjq4HevA`) and `NEXT_PUBLIC_VAULT_PROGRAM_ID` (`DiUKSs93G6wBb5FZCjJ8NhknkaVDQht1yeeCTM8K8yPB`) in `.env.local`; the mock-lender defaults are prefilled. For local faucet, crank, and zap testing, also set the server-only `TSLAX_FAUCET_KEYPAIR` as a JSON secret-key array. Never commit `.env.local` or key files.

```bash
npm run dev          # http://localhost:3000
npx tsc --noEmit     # typecheck
npm run build        # production build
```

Without the faucet signer, wallet reads and the dashboard still work, but faucet, crank, and zap routes return configuration errors.

### Programs

From the repository root, with Rust, Solana CLI, and Anchor installed:

```bash
cargo build-sbf --manifest-path programs/vault/Cargo.toml
cargo build-sbf --manifest-path programs/mock_lender/Cargo.toml
```

### Integration tests

The suite runs against the existing Devnet deployment and needs an admin keypair that matches the program admin. It posts and uses the stub oracle, so it writes to the shared Devnet pool.

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
ANCHOR_WALLET=/path/to/devnet-admin-keypair.json \
./node_modules/.bin/ts-mocha -p tsconfig.json -t 1000000 tests/vault.ts
```

The suite contains 8 tests covering existing deployment accounts, stub-price posting, deposit minting, zero-amount rejection, yield accrual and withdrawal with the 10% skim, and an informational Hermes reachability probe.

---

## Deployment

The web app lives in `app/`.

1. Import the repository into Vercel and set **Root Directory** to `app`. Framework preset: Next.js. Build command: `npm run build`.
2. Set the public environment variables from `app/.env.example` (the values are also listed above) and the server-only secrets: `TSLAX_FAUCET_KEYPAIR`, `HELIUS_WEBHOOK_SECRET`, `HERMES_HEADERS_JSON` (when Hermes posting is enabled), and a dedicated RPC URL if available.
3. Point the Helius Enhanced webhook at `https://<your-domain>/api/webhooks/helius` with the same shared secret. Without delivery, the Activity tab falls back to direct RPC history.
4. Redeploy after saving environment changes.

Server routes read Devnet on demand; no localhost service is required. For operational details, see [`docs/runbook.md`](docs/runbook.md).

---

## Limitations and path to production

This deployment is real on-chain software running with mock assets. It is **not ready for real funds yet**. The gaps below are intentional and visible:

| Gap | Current reality | Required before production |
|---|---|---|
| Mock venue | Yield comes from `drip_yield`, not borrowers. | Audited lending venue integration, exposure limits, liquidity and loss handling. |
| Simulated oracle | The stub posts a fixed `$250` price and is accepted for 24 hours. | Live Hermes feed with credentials, monitoring, and fallback policy; no admin stub on mainnet. |
| Yield economics | Crank drips 0.05 TSLAx at most every 5 minutes; pool yield is not annualized. | Real borrower interest, honest historical reporting, and no synthetic drip. |
| Thin receipt market | Meteora pair is seeded 10 + 10 and its Devnet UI is unreliable; no in-app swap. | Deep liquidity, aggregator routing, and live market data. |
| Fixed-rate zap fallback | 1 SOL = 10 TSLAx and 1 USDC = 1 TSLAx when Jupiter has no route. | Real swap routes only; remove the mint fallback. |
| Serverless state | Zap replay protection and webhook history are in memory. | Durable replay protection, database-backed history, and monitoring. |
| Single admin | On-chain admin is a single key; Squads transfer is pending. | Complete multisig transfer, timelocked upgrades, and incident procedures. |
| Wallet coverage | Phantom only; mobile relies on Phantom's in-app browser and has not had a physical-device pass in this repo. | Test matrix and additional wallet support if needed. |
| Lending risk | The mock lender cannot default; principal is available whenever the gates pass. | Model borrower default, liquidity shortfall, and loss handling; never describe principal as risk-free. |
| Audit | Programs are unaudited. | Independent security audit and remediation before mainnet. |

None of these gaps affects the validity of the Devnet proof in this README: the deposit, receipt, fee, pause, and oracle-check mechanics execute on-chain. They do affect any claim that this is a production investment product.

---

## Repository map

| Path | Contents |
|---|---|
| `programs/vault` | Anchor vault program: custody, `nTSLA`, fee math, pause, oracle gate, admin controls |
| `programs/mock_lender` | Anchor lending-pool simulation: pool, shares, liquidity, yield drips |
| `app/src/app` | Next.js pages (`/`, `/app`, `/app/activity-earn`, `/app/pool`) and API routes |
| `app/src/components` | Wallet button, position cards, statement, history timeline, zap modal, charts, theme, toasts |
| `app/src` | Client logic: `vault.ts`, `yield.ts`, `history.ts`, `flows.ts`, `errors.ts`, `pyth.ts`, configuration |
| `scripts` | Pool, custody, admin, migration, multisig, and Devnet crank helpers |
| `tests` | Devnet Anchor integration suite (8 tests) |
| `docs` | [PRD](docs/prd.md), [architecture](docs/architecture.md), [handoff log](docs/handoff.md), [runbook](docs/runbook.md) |

Older planning notes in `docs` may describe Kamino or earlier milestones; the deployed code, tests, and the addresses above are the source of truth for this build.

---

## License and disclaimer

[MIT](LICENSE). TSLAx, nTSLA, and all Devnet assets here are mocks with no monetary value. Nothing in this repository is investment advice or an offer of a financial product.
