"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const productLinks = [
  { href: "/stateproof", label: "StateProof", num: "01" },
  { href: "/evidence", label: "Attest", num: "02" },
  { href: "/bench", label: "BenchLedger", num: "03" },
  { href: "/duty", label: "DutyDesk", num: "04" }
];

export function SideNav() {
  const pathname = usePathname();
  return (
    <>
      <p className="side-label">Products</p>
      <nav className="side-nav" aria-label="Products">
        {productLinks.map((link) => (
          <Link key={link.href} href={link.href} className={`side-link ${pathname === link.href ? "active" : ""}`}>
            <span>{link.label}</span>
            <span className="num">{link.num}</span>
          </Link>
        ))}
      </nav>
      <p className="side-label">Strategy</p>
      <nav className="side-nav" aria-label="Strategy">
        <Link href="/decision" className={`side-link ${pathname === "/decision" ? "active" : ""}`}>
          <span>Decision memo</span>
          <span className="num">→</span>
        </Link>
        <Link href="/" className="side-link">
          <span>Public overview</span>
          <span className="num">↗</span>
        </Link>
      </nav>
    </>
  );
}
