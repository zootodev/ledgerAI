import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@/components/ui/toast";
import { IdleSessionGuard } from "@/components/auth/idle-session-guard";
import { resolveSessionLimits } from "@/lib/auth/session-limits";
import { siteUrl } from "@/lib/site";
import { isAskV2Available } from "@/lib/ask-v2/config";
import { AskV2AvailabilityProvider } from "@/components/layout/ask-v2-availability";
import "./globals.css";

const bricolage = localFont({
  src: "./fonts/BricolageGrotesque-Variable.ttf",
  variable: "--font-bricolage",
  weight: "200 800",
  display: "swap",
});

// SG1-04: the proxy emits a request-scoped nonce CSP. Next only stamps inline
// scripts with the nonce when it renders the HTML per request, so every page
// must be server-rendered. A prerendered (static) page ships inline flight
// scripts without the nonce and they would be blocked by script-src.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: "LedgerAI | Simple books for Nigerian small businesses",
    template: "%s | LedgerAI",
  },
  description:
    "Upload OPay, Kuda, GTBank or Moniepoint statements and keep a clean record of sales, transfers and expenses.",
  applicationName: "LedgerAI",
  openGraph: {
    type: "website",
    siteName: "LedgerAI",
    title: "LedgerAI | Simple books for Nigerian small businesses",
    description:
      "Upload OPay, Kuda, GTBank or Moniepoint statements and keep a clean record of sales, transfers and expenses.",
  },
  twitter: {
    card: "summary_large_image",
    title: "LedgerAI | Simple books for Nigerian small businesses",
    description:
      "Upload OPay, Kuda, GTBank or Moniepoint statements and keep a clean record of sales, transfers and expenses.",
  },
};

// Next.js reads themeColor from the viewport export. Keep it in step with the
// brand token so browser chrome matches the app.
export const viewport: Viewport = {
  themeColor: "#1c4b36",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The guard is mounted once for the whole app, but stays inert on public
  // routes. Only the idle duration crosses the server/client boundary.
  const { idleMs } = resolveSessionLimits();

  return (
    <html lang="en-NG" className={`${bricolage.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <AskV2AvailabilityProvider available={isAskV2Available()}>
          {children}
        </AskV2AvailabilityProvider>
        <IdleSessionGuard idleMs={idleMs} />
        <Toaster />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
