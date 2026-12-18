"use client";

import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import type { WalletError } from "@solana/wallet-adapter-base";
import { useCallback, useMemo } from "react";
import { SOLANA_RPC_URL } from "../config";
import { isMobileBrowser, isPhantomInjected } from "../wallet";

import "@solana/wallet-adapter-react-ui/styles.css";

export default function Providers({ children }: { children: React.ReactNode }) {
  const wallets = useMemo(() => {
    if (
      typeof window !== "undefined" &&
      isMobileBrowser() &&
      !isPhantomInjected()
    ) {
      return [];
    }
    return [new PhantomWalletAdapter()];
  }, []);

  const onWalletError = useCallback((error: WalletError) => {
    console.error(`[wallet] ${error.name}: ${error.message}`);
  }, []);

  return (
    <ConnectionProvider endpoint={SOLANA_RPC_URL}>
      <WalletProvider wallets={wallets} autoConnect onError={onWalletError}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
