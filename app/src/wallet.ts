export const MOBILE_WALLET_ADAPTER_NAME = "Mobile Wallet Adapter";

export type WalletConnectAction =
  | { type: "open-modal" }
  | { type: "select-phantom" }
  | { type: "open-phantom-browse" };

export function planWalletConnect(params: {
  mobile: boolean;
  phantomInjected: boolean;
  phantomAdapterInstalled: boolean;
  hasInstalledWallet: boolean;
  hasMobileWalletAdapter: boolean;
}): WalletConnectAction {
  if (!params.mobile) return { type: "open-modal" };
  if (params.phantomInjected) {
    return params.phantomAdapterInstalled
      ? { type: "select-phantom" }
      : { type: "open-modal" };
  }
  if (params.hasInstalledWallet || params.hasMobileWalletAdapter) {
    return { type: "open-modal" };
  }
  return { type: "open-phantom-browse" };
}

export function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
    .userAgentData;
  if (typeof uaData?.mobile === "boolean") return uaData.mobile;
  const iPadOs =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return (
    iPadOs ||
    /android|iphone|ipad|ipod|iemobile|blackberry|mobile/i.test(navigator.userAgent)
  );
}

export function isPhantomInjected(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    phantom?: { solana?: { isPhantom?: boolean } };
    solana?: { isPhantom?: boolean };
  };
  return Boolean(w.phantom?.solana?.isPhantom || w.solana?.isPhantom);
}

export function phantomBrowseUrl(target?: string): string {
  const href = target ?? (typeof window !== "undefined" ? window.location.href : "");
  const ref = typeof window !== "undefined" ? window.location.origin : "";
  const url = `https://phantom.com/ul/browse/${encodeURIComponent(href)}`;
  return ref ? `${url}?ref=${encodeURIComponent(ref)}` : url;
}
