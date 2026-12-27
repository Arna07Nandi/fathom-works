import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fathom Works — Four bets on the hard part of AI",
  description:
    "Production-shaped ventures for verifiable RL environments, audit evidence, calibrated experts and customs refund operations.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
