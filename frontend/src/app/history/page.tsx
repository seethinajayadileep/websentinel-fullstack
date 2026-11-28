import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryList } from "@/components/history/history-list";
import { ScoreLegend } from "@/components/site/score-legend";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";

export const metadata: Metadata = {
  title: "Recent checks",
  description: "The latest addresses checked by the WebSentinel service.",
};

export default function HistoryPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <p className="eyebrow">Recent checks</p>
        <h1 className="mt-3 max-w-2xl font-sans tracking-tight text-[clamp(2.6rem,5vw,4rem)] leading-[0.98] text-ink">
          The latest addresses this service has checked.
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
          This is the shared recent list from the checker, not a private account. Open any row for the full result and the PDF report.
        </p>
        <ScoreLegend className="mt-6" />
        <div className="mt-10">
          <Suspense fallback={<p className="text-muted">Loading recent checks…</p>}>
            <HistoryList />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
