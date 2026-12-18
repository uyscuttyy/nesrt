"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";
import {
  MOBILE_WALLET_ADAPTER_NAME,
  isMobileBrowser,
  isPhantomInjected,
  phantomBrowseUrl,
  planWalletConnect,
} from "../wallet";

export default function ConnectWalletButton() {
  const { connected, connecting, publicKey, disconnect, wallets, select } = useWallet();
  const { setVisible } = useWalletModal();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <button className="btn btn-primary wallet-btn" disabled aria-label="Loading wallet">
        <span className="spinner" aria-hidden="true" />
      </button>
    );
  }

  if (connected && publicKey) {
    const addr = publicKey.toBase58();
    const short = addr.length > 12 ? `${addr.slice(0, 4)}...${addr.slice(-4)}` : addr;
    return (
      <div className="wallet-connected">
        <span className="wallet-dot" aria-hidden="true" />
        <span className="wallet-address">{short}</span>
        <button
          className="wallet-disconnect"
          onClick={() => void disconnect()}
          aria-label="Disconnect wallet"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M17 17L7 7M7 17L17 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    );
  }

  function planCurrentConnect() {
    return planWalletConnect({
      mobile: isMobileBrowser(),
      phantomInjected: isPhantomInjected(),
      phantomAdapterInstalled: wallets.some(
        (w) =>
          w.adapter.name === "Phantom" &&
          w.readyState === WalletReadyState.Installed
      ),
      hasInstalledWallet: wallets.some(
        (w) => w.readyState === WalletReadyState.Installed
      ),
      hasMobileWalletAdapter: wallets.some(
        (w) =>
          w.adapter.name === MOBILE_WALLET_ADAPTER_NAME &&
          w.readyState === WalletReadyState.Loadable
      ),
    });
  }

  function handleConnect() {
    const action = planCurrentConnect();

    if (action.type === "open-phantom-browse") {
      window.location.assign(phantomBrowseUrl());
      return;
    }

    if (action.type === "select-phantom") {
      const phantom = wallets.find(
        (w) =>
          w.adapter.name === "Phantom" &&
          w.readyState === WalletReadyState.Installed
      );
      if (phantom) {
        select(phantom.adapter.name);
      } else {
        setVisible(true);
      }
      return;
    }

    setVisible(true);
  }

  const opensInPhantom = planCurrentConnect().type === "open-phantom-browse";
  const mobile = isMobileBrowser();
  const phantomInjected = isPhantomInjected();

  return (
    <div className="wallet-connect-group">
      <button
        className="btn btn-primary wallet-btn"
        onClick={handleConnect}
        disabled={connecting}
        aria-label={
          opensInPhantom
            ? "Open Nesrt in Phantom"
            : mobile && phantomInjected
              ? "Connect Phantom"
              : "Connect wallet"
        }
        title={
          opensInPhantom
            ? "Opens Nesrt inside the Phantom in-app browser"
            : undefined
        }
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a2 2 0 0 1 2 2v1.5" strokeLinecap="round" />
          <path d="M4 7.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.5" strokeLinecap="round" />
          <path d="M20 9.5h-4a3 3 0 0 0 0 6h4a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1Z" />
          <circle cx="16.5" cy="12.5" r="0.75" fill="currentColor" stroke="none" />
        </svg>
        <span>
          {connecting
            ? "Connecting"
            : opensInPhantom
              ? "Open in Phantom"
              : mobile && phantomInjected
                ? "Connect Phantom"
                : "Connect wallet"}
        </span>
      </button>
      {opensInPhantom ? (
        <span className="wallet-hint">Connects inside Phantom</span>
      ) : null}
    </div>
  );
}
