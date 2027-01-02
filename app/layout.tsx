import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Fraunces, Inter } from "next/font/google";
import Starfield from "@/components/Starfield";
import ServiceWorker from "@/components/ServiceWorker";
import ReadingPrefsBoot from "@/components/ReadingPrefsBoot";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bedtime Tale Generator",
  description:
    "Pick a tale type, add a hero, and get a calm bedtime story for little ones or a full adventure for ages six and up.",
  appleWebApp: {
    capable: true,
    title: "Bedtime Tales",
    // The status bar is drawn over the page so the night sky runs under it.
    statusBarStyle: "black-translucent",
  },
};

/**
 * `viewport` is a server-component export, which is why it lives here and not
 * in any of the "use client" pages.
 *
 * `viewportFit: "cover"` lets the starfield run under the notch and the home
 * indicator; `.page-shell` in globals.css puts the content back inside them
 * with `env(safe-area-inset-*)`.
 *
 * `maximumScale`/`userScalable` are deliberately left alone. Locking zoom is a
 * common thing to do to make an app "feel native" and it takes pinch-to-zoom
 * away from anyone who needs it — which, for a page of prose read in the dark,
 * is exactly the wrong trade. The A−/A+ control is an addition to that, not a
 * replacement for it.
 */
export const viewport: Viewport = {
  themeColor: "#0b1026",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Starfield />
        <ReadingPrefsBoot />
        {/* The update notice stays in document flow, above the reading controls. */}
        <ServiceWorker />
        {children}
        {/*
          GoatCounter page views, on the owner's site-wide `zaher-karp` code.
          GoatCounter keys a page on its path alone, so without the host prefix
          this app's `/` would be counted as www.zaherkarp.com's homepage. The
          settings have to exist before count.js runs, which is why they are
          `beforeInteractive` (injected into the HTML, run in order) and the
          counter is not. Only the path is sent; the URL never carries a name.
        */}
        <Script id="goatcounter-settings" strategy="beforeInteractive">
          {`window.goatcounter = { path: function (p) { return location.host + p } };`}
        </Script>
        <Script
          data-goatcounter="https://zaher-karp.goatcounter.com/count"
          src="https://gc.zgo.at/count.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
