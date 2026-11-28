import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import "./globals.css";

const sans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "WebSentinel",
    template: "%s · WebSentinel",
  },
  description:
    "Paste a link. WebSentinel checks the domain, certificate, redirects and the page itself, then tells you in plain words.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper text-ink">
        <script
          dangerouslySetInnerHTML={{
            __html:
              'document.documentElement.classList.toggle("pin-fallback",window.innerHeight<720||matchMedia("(prefers-reduced-motion: reduce)").matches)',
          }}
        />
        <a
          href="#check"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
        >
          Skip to the checker
        </a>
        <SmoothScroll />
        {children}
      </body>
    </html>
  );
}
