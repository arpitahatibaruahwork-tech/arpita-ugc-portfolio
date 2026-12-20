import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arpita | UGC Scrapbook",
  description: "Arpita's UGC creator portfolio for skincare, makeup and fashion.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Browser extensions can add attributes to <html> before React hydrates.
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=DM+Sans:wght@400;500;600;700;800&family=Kalam:wght@400;700&family=Space+Mono:wght@400;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
