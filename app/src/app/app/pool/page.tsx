"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { useCallback, useEffect, useState } from "react";
import BN from "bn.js";
import { TSLAX_MINT } from "../../../config";
import { deriveAddresses } from "../../../vault";
import { fmtAmount, shortAddress } from "../../../format";
import { friendlyError } from "../../../errors";
import Navbar from "@/components/Navbar";
import { ToastStack, useToasts } from "@/components/Toasts";

const BIN_STEP = 25;
const FEE_BPS = 25; // 0.25%
const TARGET_PRICE = 1.0; // 1 nTSLA = 1 USDC
const PAIR_KEY = "nesrt-lb-pair";
const SEED_X_BASE = 10_000_000n; // 10 USDC (6 decimals, tokenX sorts first)
const SEED_Y_BASE = 10_000_000n; // 10 nTSLA
const SEED_HALF_WIDTH_BINS = 10;

type QuoteToken = { mint: string; amountUi: number };

/**
 * Permissionless nTSLA/USDC DLMM pool creation with a custom 0.25% fee.
 * Meteora's UI only offers a 10% tier for unverified devnet tokens, so we
 * build the customizable-permissionless transaction here and the user signs
 * with Phantom. Liquidity is added afterwards on Meteora's pool page.
 */
export default function PoolPage() {
  const { connection } = useConnection();
  const { connected, publicKey, sendTransaction } = useWallet();
  const [quote, setQuote] = useState<QuoteToken | null>(null);
  const [ntslaBalance, setNtslaBalance] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [existingPair, setExistingPair] = useState<string | null>(null);
  const [createdPair, setCreatedPair] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { toasts, push, dismiss } = useToasts();

  const scanQuote = useCallback(async () => {
    if (!connected || !publicKey) return;
    setScanning(true);
    try {
      const { receiptMint } = deriveAddresses();
      const receipt = receiptMint.toBase58();
      const resp = await connection.getParsedTokenAccountsByOwner(publicKey, {
        programId: TOKEN_PROGRAM_ID,
      });
      const candidates: QuoteToken[] = [];
      let receiptBalance = 0;
      for (const acc of resp.value) {
        const info = (acc.account.data as unknown as { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number } } } }).parsed?.info;
        if (!info?.mint) continue;
        if (info.mint === receipt) {
          receiptBalance = info.tokenAmount?.uiAmount ?? 0;
          continue;
        }
        if (info.mint === TSLAX_MINT) continue;
        const amt = info.tokenAmount?.uiAmount ?? 0;
        if (amt > 0) candidates.push({ mint: info.mint, amountUi: amt });
      }
      candidates.sort((a, b) => b.amountUi - a.amountUi);
      setNtslaBalance(receiptBalance);
      setQuote(candidates[0] ?? null);
      if (!candidates[0]) setNote("No USDC-like token found. Get devnet USDC from faucet.circle.com first.");
    } catch (e) {
      push(friendlyError(e));
    } finally {
      setScanning(false);
    }
  }, [connected, publicKey, connection, push]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PAIR_KEY);
      if (saved) setCreatedPair(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void scanQuote();
  }, [scanQuote]);

  useEffect(() => {
    (async () => {
      if (!quote) return;
      try {
        const DLMM = resolveDLMM(await import("@meteora-ag/dlmm"));
        const { receiptMint } = deriveAddresses();
        const mints = [new PublicKey(receiptMint.toBase58()), new PublicKey(quote.mint)].sort((a, b) =>
          a.toBuffer().compare(b.toBuffer())
        );
        // NOTE: the SDK's *IfExists only derives the PDA — verify the account.
        const found = await DLMM.getCustomizablePermissionlessLbPairIfExists(
          connection,
          mints[0],
          mints[1],
          { cluster: "devnet" } as never
        );
        const live = found ? await connection.getAccountInfo(found) : null;
        setExistingPair(live ? found!.toBase58() : null);
      } catch {
        setExistingPair(null);
      }
    })();
  }, [quote, connection]);

  async function onCreate() {
    if (!publicKey || !quote) return;
    setBusy(true);
    setNote("");
    try {
      const DLMMmod = await import("@meteora-ag/dlmm");
      const DLMM = resolveDLMM(DLMMmod);
      const ActivationType = (
        DLMMmod as unknown as { ActivationType?: { Slot: number } }
      ).ActivationType ?? { Slot: 0 };
      const { receiptMint } = deriveAddresses();
      const mints = [new PublicKey(receiptMint.toBase58()), new PublicKey(quote.mint)].sort((a, b) =>
        a.toBuffer().compare(b.toBuffer())
      );
      const already = await DLMM.getCustomizablePermissionlessLbPairIfExists(
        connection,
        mints[0],
        mints[1],
        { cluster: "devnet" } as never
      );
      const alreadyLive = already ? await connection.getAccountInfo(already) : null;
      if (already && alreadyLive) {
        setExistingPair(already.toBase58());
        setNote("Pool already exists. No need to create it.");
        return;
      }
      const activeId = DLMM.getBinIdFromPrice(TARGET_PRICE, BIN_STEP, false);
      // Activation must lie in the future at execution time (slots ~400ms).
      // Generous buffer: users can take minutes on the approval dialog.
      const slot = (await connection.getSlot("confirmed")) + 3600;
      const tx = await DLMM.createCustomizablePermissionlessLbPair2(
        connection,
        new BN(BIN_STEP),
        mints[0],
        mints[1],
        new BN(activeId),
        new BN(FEE_BPS),
        ActivationType.Slot,
        false,
        publicKey,
        new BN(slot),
        undefined,
        undefined,
        undefined,
        { cluster: "devnet" } as never
      );
      // Set payer + blockhash explicitly: the wallet adapter throws an opaque
      // error when it must prepare these itself on a heavy SDK transaction.
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const sig = await sendTransaction(tx, connection);
      const conf = await connection.confirmTransaction(sig, "confirmed");
      if (conf.value.err) {
        const failed = await connection
          .getTransaction(sig, { maxSupportedTransactionVersion: 0 })
          .catch(() => null);
        const logs = failed?.meta?.logMessages?.slice(-4).join(" | ") ?? "";
        throw new Error(`Pool transaction failed on-chain: ${JSON.stringify(conf.value.err)} ${logs}`.slice(0, 300));
      }
      // Verify the pair account actually exists (a derived address proves nothing).
      const derived = await DLMM.getCustomizablePermissionlessLbPairIfExists(
        connection,
        mints[0],
        mints[1],
        { cluster: "devnet" } as never
      );
      const onchain = derived ? await connection.getAccountInfo(derived) : null;
      if (!derived || !onchain) {
        throw new Error(`Transaction confirmed but no pair account found for ${derived ? derived.toBase58() : "unknown"}.`);
      }
      const addr = derived.toBase58();
      if (addr) {
        try {
          localStorage.setItem(PAIR_KEY, addr);
        } catch {
          /* ignore */
        }
        setCreatedPair(addr);
      }
      setNote(sig ? `Pool created. Signature: ${sig}` : "Pool created.");
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      const stack =
        e instanceof Error && e.stack
          ? e.stack.split("\n").slice(0, 4).join(" | ").slice(0, 400)
          : "";
      console.error("[pool]", e);
      // Show the raw message too so it can be pasted back for debugging.
      setNote(`Failed: ${raw.slice(0, 300)}${stack ? `: ${stack}` : ""}`);
      push(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const shownPair = createdPair ?? existingPair;

  const [poolStatus, setPoolStatus] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!shownPair) {
        setPoolStatus(null);
        return;
      }
      try {
        const DLMMmod = await import("@meteora-ag/dlmm");
        const DLMM = resolveDLMM(DLMMmod);
        const dlmm = await DLMM.create(connection, new PublicKey(shownPair), {
          cluster: "devnet",
        } as never);
        const activeBin: number = dlmm.lbPair?.activeId ?? dlmm.activeBinId;
        const binStep: number = dlmm.lbPair?.binStep ?? BIN_STEP;
        setPoolStatus(
          Number.isFinite(activeBin)
            ? `Live · bin step ${binStep} · active bin ${activeBin}`
            : "Live"
        );
      } catch {
        setPoolStatus("Live (details unavailable)");
      }
    })();
  }, [shownPair, connection]);

  /** Seed 10 USDC + 10 nTSLA into a Spot position around the active bin. */
  async function onSeed() {
    if (!publicKey || !shownPair) return;
    setBusy(true);
    setNote("");
    try {
      const DLMMmod = await import("@meteora-ag/dlmm");
      const DLMM = resolveDLMM(DLMMmod);
      const m = DLMMmod as unknown as Record<string, unknown>;
      const StrategyType =
        (m.StrategyType as { Spot?: number } | undefined) ?? { Spot: 0 };
      const LB_PROGRAM_IDS = m.LBCLMM_PROGRAM_IDS as
        | { devnet?: string }
        | undefined;
      const lbProgramId = new PublicKey(
        LB_PROGRAM_IDS?.devnet ?? "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo"
      );
      const pairKey = new PublicKey(shownPair);
      const pairInfo = await connection.getAccountInfo(pairKey);
      if (!pairInfo) throw new Error("Pair account not found on-chain yet.");
      const dlmm = await DLMM.create(connection, pairKey, {
        cluster: "devnet",
      } as never);
      const activeBin: number = dlmm.lbPair?.activeId ?? dlmm.activeBinId;
      if (!Number.isFinite(activeBin)) throw new Error("Could not read pool active bin.");
      const minBin = activeBin - SEED_HALF_WIDTH_BINS;
      const maxBin = activeBin + SEED_HALF_WIDTH_BINS;
      setNote(`Active bin ${activeBin}. Initializing bin arrays ${minBin}…${maxBin}…`);

      // Collect unique bin-array indexes covering the range.
      const toIdx = (id: number): number => {
        const fn = m.binIdToBinArrayIndex as
          | ((binId: unknown) => { toNumber?: () => number } | number)
          | undefined;
        if (fn) {
          const v = fn(new BN(id));
          return typeof v === "number" ? v : v.toNumber ? v.toNumber() : Math.floor(id / 70);
        }
        return Math.floor(id / 70);
      };
      const idxSet = new Set<number>();
      for (let b = minBin; b <= maxBin; b++) idxSet.add(toIdx(b));
      const deriveBinArray = m.deriveBinArray as unknown as
        | ((pair: PublicKey, index: unknown, programId: PublicKey) => [PublicKey, number])
        | undefined;
      const missing: InstanceType<typeof BN>[] = [];
      for (const idx of idxSet) {
        const addr = deriveBinArray
          ? deriveBinArray(pairKey, new BN(idx), lbProgramId)[0]
          : null;
        if (!addr || !(await connection.getAccountInfo(addr))) missing.push(new BN(idx));
      }
      if (missing.length > 0) {
        setNote(`Initializing ${missing.length} bin array(s)… (approve in Phantom)`);
        const ixs = await dlmm.initializeBinArrays(missing, publicKey);
        const tx0 = new Transaction();
        for (const ix of ixs) tx0.add(ix);
        tx0.feePayer = publicKey;
        tx0.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
        const sig0 = await sendTransaction(tx0, connection);
        const conf0 = await connection.confirmTransaction(sig0, "confirmed");
        if (conf0.value.err) throw new Error(`Bin array init failed: ${JSON.stringify(conf0.value.err)}`);
      }

      setNote("Creating position + adding 10 USDC + 10 nTSLA… (approve in Phantom)");
      const positionKeypair = Keypair.generate();
      const strategy = {
        maxBinId: maxBin,
        minBinId: minBin,
        strategyType: StrategyType.Spot ?? 0,
      };
      const tx = await dlmm.initializePositionAndAddLiquidityByStrategy({
        positionPubKey: positionKeypair.publicKey,
        totalXAmount: new BN(SEED_X_BASE.toString()),
        totalYAmount: new BN(SEED_Y_BASE.toString()),
        strategy,
        user: publicKey,
        slippage: 1,
      });
      const txs = Array.isArray(tx) ? tx : [tx];
      let lastSig = "";
      for (const t of txs) {
        t.feePayer = publicKey;
        t.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
        lastSig = await sendTransaction(t, connection, {
          signers: [positionKeypair],
        });
        const conf = await connection.confirmTransaction(lastSig, "confirmed");
        if (conf.value.err) {
          const failed = await connection
            .getTransaction(lastSig, { maxSupportedTransactionVersion: 0 })
            .catch(() => null);
          const logs = failed?.meta?.logMessages?.slice(-4).join(" | ") ?? "";
          throw new Error(`Liquidity failed on-chain: ${JSON.stringify(conf.value.err)} ${logs}`.slice(0, 300));
        }
      }
      setNote(
        `Liquidity seeded. Position ${positionKeypair.publicKey.toBase58()} · ${lastSig}`
      );
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      console.error("[pool-seed]", e);
      setNote(`Failed: ${raw.slice(0, 300)}`);
      push(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <Navbar />
      <div className="shell page">
        <header className="page-head">
          <div>
            <h1>Liquidity.</h1>
            <p className="lede">
              The nTSLA/USDC market. Add depth, earn fees, and let holders swap
              without withdrawing.
            </p>
            <p className="fine">
              This is a separate market from the vault lending route. Deposits here
              do not earn borrowing yield.
            </p>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => void scanQuote()}
            disabled={busy || scanning}
          >
            {scanning ? "Scanning" : "Rescan wallet"}
          </button>
        </header>

        {!connected ? (
          <section className="empty-state">
            <h2>Connect a wallet to add liquidity.</h2>
            <p>Your tokens and positions stay in your wallet.</p>
          </section>
        ) : (
          <div className="pool-layout">
            <section className="panel">
              <div className="panel-head">
                <h2>Your liquidity</h2>
                <span className="fine">nTSLA/USDC</span>
              </div>
              <dl className="simple-list">
                <div>
                  <dt>You supply</dt>
                  <dd>
                    <strong className="mono">
                      {ntslaBalance === null
                        ? "Not available"
                        : `${fmtAmount(ntslaBalance, 4)} nTSLA`}
                    </strong>
                    <span className="fine">Receipt tokens from your vault position.</span>
                  </dd>
                </div>
                <div>
                  <dt>Paired with</dt>
                  <dd>
                    <strong className="mono">
                      {quote
                        ? `${fmtAmount(quote.amountUi, 4)} ${shortAddress(quote.mint)}`
                        : scanning
                          ? "Scanning"
                          : "Not found"}
                    </strong>
                    <span className="fine">
                      Auto-detected from your wallet. TSLAx and nTSLA are excluded.
                    </span>
                  </dd>
                </div>
              </dl>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>How this pool works</h2>
              </div>
              <dl className="terms terms-compact">
                <div className="term-row">
                  <dt>0.25% fee goes to you</dt>
                  <dd>
                    Every swap pays 0.25%, split across liquidity providers. It lands
                    in your position.
                  </dd>
                </div>
                <div className="term-row">
                  <dt>Bin step 25 sets the price grid</dt>
                  <dd>
                    Prices move in discrete bins 0.25% apart instead of a smooth
                    curve. Trades hop bin to bin.
                  </dd>
                </div>
                <div className="term-row">
                  <dt>Your range can run out</dt>
                  <dd>
                    Seeding covers 10 bins around 1.0. If price leaves the range you
                    end up in one token and stop earning until it returns.
                  </dd>
                </div>
              </dl>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>Pool facts</h2>
              </div>
              <dl className="simple-list">
                <div>
                  <dt>Parameters</dt>
                  <dd>
                    <strong>0.25% fee, bin 25, price 1.0</strong>
                    <span className="fine">Fixed at creation. It cannot be changed later.</span>
                  </dd>
                </div>
                <div>
                  <dt>Existing pair</dt>
                  <dd>
                    <strong className="mono">
                      {existingPair ? shortAddress(existingPair) : "None found"}
                    </strong>
                    <span className="fine">Scanned from the DLMM program.</span>
                  </dd>
                </div>
              </dl>
            </section>

            <section className="panel panel-actions">
              <div>
                <h2>Create the market</h2>
                <p className="fine">
                  Meteora&apos;s UI offers a 10% tier for unverified Devnet tokens.
                  This page builds a 0.25% pool and asks Phantom to sign.
                </p>
              </div>
              <div className="trade-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => void onCreate()}
                  disabled={busy || !quote || !!existingPair}
                >
                  {busy ? "Working" : existingPair ? "Pool already exists" : "Create pool"}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => void scanQuote()}
                  disabled={busy || scanning}
                >
                  {scanning ? "Scanning" : "Rescan wallet"}
                </button>
              </div>
              {note ? <p className="fine note-line">{note}</p> : null}
            </section>

            {shownPair ? (
              <section className="panel">
                <div className="panel-head">
                  <h2>Pool status</h2>
                  <span className="data-label">{poolStatus ?? "Checking"}</span>
                </div>
                <p className="fine">
                  nTSLA/USDC liquidity depth and LP controls live on the Meteora pool
                  page.
                </p>
                <div className="venue-actions">
                  <a
                    className="btn btn-secondary btn-sm"
                    href={`https://devnet.meteora.ag/dlmm/${shownPair}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on Meteora
                  </a>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`https://explorer.solana.com/address/${shownPair}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on explorer
                  </a>
                </div>
              </section>
            ) : null}

            <section className="prose-block">
              <h2>Who can trade here, honestly</h2>
              <p>
                The pool is permissionless. Anyone technical can quote and swap
                against it with the SDK. Meteora&apos;s Devnet UI often fails to
                resolve it, so in practice Nesrt users are the working door today.
              </p>
              <p className="fine">
                Devnet reality check: no volume means no fees accrue. This pool exists
                to prove the full loop, not to promise income.
              </p>
            </section>

            {shownPair ? (
              <section className="panel">
                <div className="panel-head">
                  <h2>LB pair</h2>
                  <span className="data-label">Devnet</span>
                </div>
                <p className="mono pair-address">{shownPair}</p>
                <div className="venue-actions">
                  <a
                    className="btn btn-secondary btn-sm"
                    href={`https://devnet.meteora.ag/dlmm/${shownPair}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on Meteora
                  </a>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`https://explorer.solana.com/address/${shownPair}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on explorer
                  </a>
                </div>
                <p className="fine">
                  This pool is live and wired into the Statement trade section. Adding
                  liquidity below opens a second position alongside any existing one.
                </p>
                <div className="trade-actions">
                  <button className="btn btn-primary" onClick={() => void onSeed()} disabled={busy}>
                    {busy ? "Working" : "Seed 10 USDC + 10 nTSLA"}
                  </button>
                </div>
                <p className="fine">
                  Seeds a Spot position 10 bins around the active price. Meteora&apos;s
                  UI cannot load these tokens, so this page builds it for Phantom to
                  sign. Two approvals: bin arrays, then position.
                </p>
              </section>
            ) : null}
          </div>
        )}
        <ToastStack toasts={toasts} onDismiss={dismiss} />
      </div>
    </main>
  );
}

function resolveDLMM(mod: unknown): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getCustomizablePermissionlessLbPairIfExists: (...args: any[]) => Promise<PublicKey | null>;
  getBinIdFromPrice: (price: number, binStep: number, min: boolean) => number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  createCustomizablePermissionlessLbPair2: (...args: any[]) => Promise<import("@solana/web3.js").Transaction>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  create: (...args: any[]) => Promise<any>;
} {
  const m = mod as Record<string, unknown>;
  const cls = (m.default ?? m.DLMM) as never;
  if (!cls) throw new Error("DLMM SDK failed to load. Refresh and try again.");
  return cls as never;
}
