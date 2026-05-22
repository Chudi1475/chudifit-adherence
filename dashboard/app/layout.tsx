import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "chudifit adherence",
  description: "client adherence + churn risk dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="border-b border-[var(--border)] px-6 py-4 flex gap-6 text-sm">
          <Link href="/" className="font-semibold">chudifit / adherence</Link>
          <Link href="/" className="text-[var(--muted)] hover:text-white">flagged</Link>
          <Link href="/drafts" className="text-[var(--muted)] hover:text-white">drafts</Link>
          <Link href="/runs" className="text-[var(--muted)] hover:text-white">runs</Link>
        </nav>
        <main className="px-6 py-8 max-w-5xl mx-auto">{children}</main>
      </body>
    </html>
  );
}
