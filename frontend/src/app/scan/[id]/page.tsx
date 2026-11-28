import { Suspense } from "react";
import type { Metadata } from "next";
import { ScanScreen } from "@/components/results/scan-screen";

export const metadata: Metadata = {
  title: "Check result",
};

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="eyebrow">Loading the check</p>
        </div>
      }
    >
      <ScanScreen />
    </Suspense>
  );
}
