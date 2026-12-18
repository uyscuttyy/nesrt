"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ConnectWalletButton from "@/components/ConnectWalletButton";

const items = [
  { href: "/app", label: "Position", exact: true },
  { href: "/app/activity-earn", label: "Statement" },
  { href: "/app/pool", label: "Liquidity" },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link className="brand" href="/">
          Nesrt
        </Link>
        <nav className="navbar-links" aria-label="Primary">
          {items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={active ? "nav-link nav-link-active" : "nav-link"}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="navbar-right">
          <ConnectWalletButton />
          <span className="network-tag">Devnet</span>
        </div>
      </div>
    </header>
  );
}
